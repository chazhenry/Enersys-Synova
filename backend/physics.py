"""Deterministic educational model, SI units, no wall clock or random inputs.

Photographic enclosure reference; electrical/thermal coefficients are illustrative,
not EnerSys firmware, validated cell data, or a hardware control implementation.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
import math
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

Chemistry = Literal['Li-Ion', 'TPPL', 'Flooded Lead-Acid']


class Setup(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    voltage: Literal[24, 36, 48, 80, 96] = 48
    capacity_ah: float = Field(default=600, ge=50, le=3000)
    chemistry: Chemistry = 'Li-Ion'
    starting_soc: float = Field(default=25, ge=0, le=100)
    module_count: int = Field(default=3, ge=1, le=3)
    module_kw: float = Field(default=5, ge=1, le=5)
    rated_current: float = Field(default=300, ge=10, le=600)
    ambient_c: float = Field(default=25, ge=-10, le=55)


class Command(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    action: Literal['start', 'stop', 'reset', 'configure', 'fault', 'module', 'insert', 'limits', 'speed', 'acknowledge']
    setup: Setup | None = None
    fault: Literal['anti_arc', 'reverse_polarity', 'overtemp', 'module_1', 'module_2', 'module_3'] | None = None
    enabled: bool = True
    module_id: int | None = Field(default=None, ge=1, le=3)
    status: Literal['ONLINE', 'OFFLINE', 'REMOVED'] | None = None
    grid_power_limit_kw: float | None = Field(default=None, ge=0, le=100)
    facility_load_kw: float | None = Field(default=None, ge=0, le=100)
    plc_power_limit_w: int | None = Field(default=None, ge=0, le=65535)
    multiplier: Literal[1, 10, 60] | None = None


@dataclass
class PowerModule:
    id: int
    status: Literal['ONLINE', 'OFFLINE', 'FAULT', 'REMOVED'] = 'ONLINE'
    temp_c: float = 25
    output_kw: float = 0
    fan_rpm: float = 0


def efficiency(load_pct: float) -> float:
    """Continuous, bounded SiC curve; percent load in [0,100]."""
    x = max(0, min(100, load_pct))
    if x <= 15:
        return .935
    if x < 40:
        return .935 + (x - 15) / 25 * .035
    if x <= 80:
        return .97
    return .97 - (x - 80) / 20 * .01


class Simulator:
    DT = .1

    def __init__(self, setup: Setup | None = None):
        self.setup = setup or Setup()
        self.multiplier = 1
        self.grid_power_limit_kw = 100.0
        self.facility_load_kw = 0.0
        self.plc_power_limit_w: int | None = None
        self.tick_count = 0
        self.session_id = 0
        self.events: list[dict] = []
        self.reset()

    def log(self, text: str, kind='info'):
        self.events.append({'id': self.event_id, 't': self.tick_count * self.DT, 'kind': kind, 'text': text, 'acknowledged': False})
        self.event_id += 1
        self.events = self.events[-80:]

    def reset(self):
        self.session_id += 1
        self.tick_count = 0
        self.event_id = 0
        self.events = []
        self.modules = [PowerModule(i+1, temp_c=self.setup.ambient_c) for i in range(self.setup.module_count)]
        self.soc = self.setup.starting_soc
        self.charging = False
        self.complete = self.soc >= 100
        self.faults = {'anti_arc': False, 'reverse_polarity': False, 'overtemp': False}
        self.kwh = self.ac_kwh = self.charge_seconds = 0.0
        self.dc_voltage = self.dc_current = self.dc_kw = self.ac_kw = self.heat_w = self.efficiency_pct = 0.0
        self.stage = 'COMPLETE' if self.complete else 'IDLE'
        self.recalculate()
        self.log('Digital twin ready. Connect a battery and start a charge session.')

    @property
    def active(self):
        return [m for m in self.modules if m.status == 'ONLINE']

    @property
    def max_dc_current(self):
        return self.setup.rated_current * len(self.active) / self.setup.module_count

    @property
    def critical(self):
        return any(self.faults.values()) or not self.active

    @property
    def fault_mask(self):
        return (int(self.faults['anti_arc']) | int(self.faults['reverse_polarity']) << 1
                | int(self.modules[0].status == 'FAULT') << 2 | int(self.faults['overtemp']) << 3
                | int(len(self.modules) > 1 and self.modules[1].status == 'FAULT') << 4
                | int(len(self.modules) > 2 and self.modules[2].status == 'FAULT') << 5)

    def battery_values(self):
        s = self.soc / 100
        v = self.setup.voltage
        li = self.setup.chemistry == 'Li-Ion'
        # OCV and terminal resistance are pack-level approximations.
        self.v_oc = v * ((.94 + .13*s + .055*s**8) if li else (.97 + .11*s + .10*s**12))
        self.r_int = v / 48 * (600 / self.setup.capacity_ah) * (.008 if li else .014)
        self.cv_voltage = v * (1.13 if li else 1.20 if self.setup.chemistry == 'TPPL' else 1.225)

    def recalculate(self):
        self.battery_values()
        self.effective_ac_limit_kw = min(max(0, self.grid_power_limit_kw - self.facility_load_kw),
                                         self.plc_power_limit_w/1000 if self.plc_power_limit_w is not None else 100)
        self.dc_voltage = self.dc_current = self.dc_kw = self.ac_kw = self.heat_w = self.efficiency_pct = 0.0
        if self.critical:
            self.charging = False
            self.stage = 'FAULT'
        elif not self.charging:
            self.stage = 'COMPLETE' if self.complete else 'IDLE'
        else:
            flooded = self.setup.chemistry == 'Flooded Lead-Acid'
            self.stage = ('BULK_CC' if self.soc < 80 else 'GASSING_CV' if self.soc < 95 else 'FINISH_CC') if flooded else ('BULK_CC' if self.soc < 80 else 'ABSORPTION_CV')
            current = min(self.max_dc_current, self.setup.capacity_ah * (.2 if flooded else .5))
            if self.stage in ('ABSORPTION_CV', 'GASSING_CV'):
                # Progressive acceptance taper, with ohmic CV ceiling.
                taper = max(.02, (100 - self.soc) / 20)
                current = min(current * taper, max(0, (self.cv_voltage - self.v_oc) / self.r_int))
            elif self.stage == 'FINISH_CC':
                current = min(current, self.setup.capacity_ah * .04)
            voltage_cap = self.setup.voltage * 1.30 if self.stage == 'FINISH_CC' else self.cv_voltage
            current = min(current, max(0, (voltage_cap-self.v_oc) / self.r_int))
            max_power = len(self.active) * self.setup.module_kw

            def conversion(amps):
                volts = min(voltage_cap, self.v_oc + amps * self.r_int)
                # CV is an actual controlled hold; pack polarization accounts for the remaining voltage.
                if self.stage in ('ABSORPTION_CV', 'GASSING_CV'):
                    volts = self.cv_voltage
                kw = volts * amps / 1000
                eta = efficiency(kw / max_power * 100)
                return volts, kw, eta, kw/eta

            low, high = 0.0, current
            for _ in range(40):
                mid = (low+high)/2
                _, power, _, ac = conversion(mid)
                if power <= max_power and ac <= self.effective_ac_limit_kw:
                    low = mid
                else:
                    high = mid
            self.dc_current = low
            self.dc_voltage, self.dc_kw, eta, self.ac_kw = conversion(low)
            self.efficiency_pct = eta * 100 if self.dc_kw > 1e-6 else 0
            self.heat_w = (self.ac_kw-self.dc_kw)*1000
        active_count = len(self.active)
        for m in self.modules:
            m.output_kw = self.dc_kw / active_count if m.status == 'ONLINE' and active_count else 0
            m.fan_rpm = (min(4800, max(700, 700 + (m.temp_c-self.setup.ambient_c)*120 + m.output_kw*220))
                         if m.status == 'ONLINE' else 0)

    def tick(self, dt: float = .1):
        if not math.isfinite(dt) or dt <= 0 or dt > 1:
            raise ValueError('Tick dt must be finite and in (0, 1].')
        # Standard scheduler always calls DT; explicit dt is for numerical experiments.
        self.recalculate()
        self.tick_count += 1
        if self.charging:
            coulombic = .995 if self.setup.chemistry == 'Li-Ion' else .95 if self.setup.chemistry == 'TPPL' else .88
            self.soc = min(100, self.soc + self.dc_current * dt / 3600 / self.setup.capacity_ah * 100 * coulombic)
            self.kwh += self.dc_kw * dt / 3600
            self.ac_kwh += self.ac_kw * dt / 3600
            self.charge_seconds += dt
            if self.soc >= 99.9:
                self.soc = 100
                self.charging = False
                self.complete = True
                self.log('Charge complete. DC output disabled.', 'success')
        for m in self.modules:
            if m.status == 'REMOVED':
                continue
            module_heat = self.heat_w / max(1, len(self.active)) if m.status == 'ONLINE' else 0
            thermal_resistance = .16 / (1 + m.fan_rpm/2400)
            target = self.setup.ambient_c + module_heat * thermal_resistance
            m.temp_c = target + (m.temp_c-target) * math.exp(-dt/90)
            if m.temp_c >= 85 and not self.faults['overtemp']:
                self.faults['overtemp'] = True
                self.log('Overtemperature trip. Allow modules to cool below 70 °C before clearing.', 'danger')
        self.recalculate()

    def service_module(self, cmd: Command):
        if cmd.module_id is None or cmd.module_id > len(self.modules):
            raise ValueError('Select a configured module bay.')
        module = self.modules[cmd.module_id-1]
        if cmd.action == 'insert':
            if module.status != 'REMOVED':
                raise ValueError('This bay is already occupied.')
            if cmd.status is not None:
                raise ValueError('Insert the module first, then start it separately.')
            module.status = 'OFFLINE'
            self.log(f'Module {module.id} inserted. Start it to enable output.')
            return
        if cmd.status is None:
            raise ValueError('Select ONLINE, OFFLINE or REMOVED.')
        if cmd.status == module.status:
            return
        if module.status == 'REMOVED':
            raise ValueError('Insert a module into this empty bay first.')
        if cmd.status == 'REMOVED':
            if module.status == 'ONLINE':
                raise ValueError('Stop the module before removing it.')
            module.temp_c = self.setup.ambient_c
            self.log(f'Module {module.id} removed. Bay {module.id} is empty.')
        elif module.status == 'FAULT':
            raise ValueError('Clear the module fault or remove the failed module.')
        elif cmd.status == 'OFFLINE':
            self.log(f'Module {module.id} stopped. It remains installed.')
        else:
            self.log(f'Module {module.id} started.', 'success')
        module.status = cmd.status

    def command(self, cmd: Command):
        action = cmd.action
        if action == 'configure':
            if self.charging:
                raise ValueError('Stop charging before changing the battery or power-bank configuration.')
            if cmd.setup is None:
                raise ValueError('A complete setup is required.')
            self.setup = cmd.setup
            self.reset()
            self.log(f'Battery configured: {self.setup.voltage} V / {self.setup.capacity_ah:g} Ah / {self.setup.chemistry}.')
        elif action == 'reset':
            self.plc_power_limit_w = None
            self.grid_power_limit_kw, self.facility_load_kw = 100., 0.
            self.reset()
        elif action == 'start':
            if self.critical:
                raise ValueError('Clear critical faults and restore at least one module before starting.')
            if self.complete:
                raise ValueError('Battery is full. Configure another starting SoC or reset the session.')
            self.charging = True
            self.log('Charge session started.', 'success')
        elif action == 'stop':
            self.charging = False
            self.log('Charge session stopped. Delivered energy retained.')
        elif action == 'speed':
            if cmd.multiplier is None:
                raise ValueError('Select 1x, 10x or 60x.')
            self.multiplier = cmd.multiplier
        elif action == 'limits':
            for key in ('grid_power_limit_kw', 'facility_load_kw', 'plc_power_limit_w'):
                if key in cmd.model_fields_set:
                    value = getattr(cmd, key)
                    if value is None and key != 'plc_power_limit_w':
                        raise ValueError('Grid and facility limits must be numeric.')
                    setattr(self, key, None if key == 'plc_power_limit_w' and value == 65535 else value)
            self.log('Synova Sync / PLC input power limits updated.')
        elif action == 'fault':
            if cmd.fault is None:
                raise ValueError('Select a fault.')
            if cmd.fault.startswith('module_'):
                index = int(cmd.fault[-1])-1
                if index >= len(self.modules) or self.modules[index].status == 'REMOVED':
                    raise ValueError('That module is not installed.')
                if self.modules[index].status == 'OFFLINE':
                    raise ValueError('Start the stopped module before injecting a fault.')
                if (self.modules[index].status == 'FAULT') == cmd.enabled:
                    return self.snapshot()
                self.modules[index].status = 'FAULT' if cmd.enabled else 'ONLINE'
                self.log(f'Module {index+1} {"fault: redundancy current clamp active" if cmd.enabled else "restored"}.', 'warning' if cmd.enabled else 'success')
            else:
                if cmd.fault == 'overtemp' and not cmd.enabled and any(m.temp_c >= 70 for m in self.modules):
                    raise ValueError('Modules must cool below 70 °C before clearing overtemperature.')
                self.faults[cmd.fault] = cmd.enabled
                self.log(f'{cmd.fault.replace("_", " ").title()} {"trip" if cmd.enabled else "cleared"}.', 'danger' if cmd.enabled else 'success')
        elif action in ('module', 'insert'):
            self.service_module(cmd)
        elif action == 'acknowledge':
            for entry in self.events:
                entry['acknowledged'] = True
        self.recalculate()
        return self.snapshot()

    def snapshot(self):
        derated = len(self.active) < self.setup.module_count
        state = 3 if self.critical else 2 if self.charging and derated else 1 if self.charging else 0
        led = 'red' if self.critical else 'green' if self.complete else 'amber' if derated else 'blue' if self.charging else 'white'
        voltage, amps = round(self.dc_voltage*10), round(self.dc_current*10)
        regs = [state, voltage, amps, round(self.ac_kw*1000), round(self.soc), self.fault_mask, 0, 0, 0,
                self.plc_power_limit_w if self.plc_power_limit_w is not None else 65535]
        can = [state, self.fault_mask, voltage & 255, voltage >> 8, amps & 255, amps >> 8, round(self.soc), self.tick_count & 255]
        return {'session_id': self.session_id, 'tick': self.tick_count, 'sim_time': round(self.tick_count*self.DT, 3), 'dt': self.DT,
                'multiplier': self.multiplier, 'setup': self.setup.model_dump(), 'modules': [asdict(m) for m in self.modules],
                'charging': self.charging, 'complete': self.complete, 'stage': self.stage, 'system_state': state, 'led': led,
                'critical': self.critical, 'cv_voltage': self.cv_voltage, 'effective_ac_limit_kw': self.effective_ac_limit_kw,
                'event_id': self.event_id,
                'soc': self.soc, 'v_oc': self.v_oc, 'r_int': self.r_int, 'dc_voltage': self.dc_voltage, 'dc_current': self.dc_current,
                'dc_kw': self.dc_kw, 'ac_kw': self.ac_kw, 'kwh': self.kwh, 'ac_kwh': self.ac_kwh, 'heat_w': self.heat_w,
                'btu_hr': self.heat_w*3.412, 'efficiency_pct': self.efficiency_pct, 'charge_seconds': self.charge_seconds,
                'max_dc_current': self.max_dc_current, 'available_kw': len(self.active)*self.setup.module_kw,
                'grid_power_limit_kw': self.grid_power_limit_kw, 'facility_load_kw': self.facility_load_kw,
                'plc_power_limit_w': self.plc_power_limit_w, 'fault_mask': self.fault_mask, 'faults': self.faults.copy(),
                'registers': regs, 'can_frames': [{'id': '0x18FF50E5', 'dlc': 8, 'data': ' '.join(f'{b:02X}' for b in can), 't': round(self.tick_count*self.DT, 1)}],
                'events': [e.copy() for e in self.events]}
