import math
import pytest
from physics import Command, Setup, Simulator, efficiency


def command(sim, action, **kwargs):
    return sim.command(Command(action=action, **kwargs))


def test_single_module_fault_is_graceful_and_immediate():
    sim = Simulator()
    command(sim, 'start')
    before = sim.dc_current
    after = command(sim, 'fault', fault='module_1')
    assert after['charging'] and after['system_state'] == 2 and after['led'] == 'amber'
    assert after['max_dc_current'] == 200
    assert after['dc_current']/before == pytest.approx(2/3, abs=.03)
    assert after['registers'][0] == 2 and after['registers'][5] == 4
    assert after['modules'][0]['output_kw'] == 0
    assert any(e['kind'] == 'warning' for e in after['events'])
    command(sim, 'fault', fault='module_1', enabled=False)
    assert sim.charging and sim.max_dc_current == 300


def test_stop_remove_insert_start_keeps_charge_session():
    sim = Simulator()
    command(sim, 'start')
    sim.tick()
    energy = sim.kwh
    with pytest.raises(ValueError, match='Stop'):
        command(sim, 'module', module_id=2, status='REMOVED')
    stopped = command(sim, 'module', module_id=2, status='OFFLINE')
    assert stopped['modules'][1]['status'] == 'OFFLINE'
    assert stopped['modules'][1]['fan_rpm'] == stopped['modules'][1]['output_kw'] == 0
    assert stopped['available_kw'] == 10 and stopped['max_dc_current'] == 200
    with pytest.raises(ValueError):
        command(sim, 'insert', module_id=2)
    removed = command(sim, 'module', module_id=2, status='REMOVED')
    assert removed['modules'][1]['status'] == 'REMOVED'
    assert removed['registers'][0] == 2 and removed['fault_mask'] == 0
    assert removed['led'] == 'amber' and removed['charging']
    sim.tick()
    assert sim.kwh > energy and sim.modules[1].fan_rpm == 0
    assert sim.modules[0].output_kw == sim.modules[2].output_kw > 0
    for status in ('ONLINE','OFFLINE'):
        with pytest.raises(ValueError, match='Insert'):
            command(sim, 'module', module_id=2, status=status)
    for enabled in (True, False):
        with pytest.raises(ValueError, match='installed'):
            command(sim, 'fault', fault='module_2', enabled=enabled)
    inserted = command(sim, 'insert', module_id=2)
    assert inserted['modules'][1]['status'] == 'OFFLINE'
    assert inserted['available_kw'] == 10 and inserted['charging']
    with pytest.raises(ValueError):
        command(sim, 'fault', fault='module_2', enabled=False)
    restored = command(sim, 'module', module_id=2, status='ONLINE')
    assert restored['max_dc_current'] == 300 and restored['available_kw'] == 15
    assert restored['registers'][0] == 1 and restored['modules'][1]['fan_rpm'] > 0


def test_faulted_module_replacement_and_last_module_loss():
    sim = Simulator(Setup(module_count=1))
    command(sim, 'start')
    command(sim, 'fault', fault='module_1')
    assert sim.fault_mask == 4 and not sim.charging
    with pytest.raises(ValueError, match='fault'):
        command(sim, 'module', module_id=1, status='ONLINE')
    empty = command(sim, 'module', module_id=1, status='REMOVED')
    assert empty['fault_mask'] == 0 and empty['system_state'] == 3
    with pytest.raises(ValueError):
        command(sim, 'insert', module_id=2)
    command(sim, 'insert', module_id=1)
    command(sim, 'module', module_id=1, status='ONLINE')
    assert not sim.charging and sim.dc_current == 0
    assert command(sim, 'start')['charging']


def test_hot_swap_and_total_module_loss():
    sim = Simulator(Setup(voltage=24))
    command(sim, 'start')
    command(sim, 'module', module_id=2, status='OFFLINE')
    assert sim.charging and sim.dc_current == pytest.approx(200)
    command(sim, 'fault', fault='module_1')
    command(sim, 'fault', fault='module_3')
    assert not sim.charging and sim.snapshot()['system_state'] == 3
    assert sim.dc_kw == 0


@pytest.mark.parametrize('fault,bit', [('anti_arc',1),('reverse_polarity',2),('overtemp',8)])
def test_critical_protection_is_latched(fault, bit):
    sim = Simulator()
    command(sim, 'start')
    command(sim, 'fault', fault=fault)
    assert not sim.charging and sim.dc_current == 0
    assert sim.fault_mask & bit
    command(sim, 'acknowledge')
    assert sim.fault_mask & bit
    with pytest.raises(ValueError):
        command(sim, 'start')
    command(sim, 'fault', fault=fault, enabled=False)
    assert not sim.charging
    command(sim, 'start')
    assert sim.charging


def test_efficiency_heat_and_energy_conservation():
    assert efficiency(10) == .935
    assert efficiency(40) == efficiency(80) == .97
    sim = Simulator()
    command(sim, 'start')
    power = sim.dc_kw
    soc = sim.soc
    sim.tick()
    assert sim.kwh == pytest.approx(power*.1/3600)
    assert sim.soc > soc
    assert sim.ac_kw == pytest.approx(sim.dc_kw / (sim.efficiency_pct/100))
    assert sim.snapshot()['btu_hr'] == pytest.approx((sim.ac_kw-sim.dc_kw)*1000*3.412)
    assert sum(m.output_kw for m in sim.modules) == pytest.approx(sim.dc_kw)


@pytest.mark.parametrize('limit', [0, 300, 8000, 15000])
def test_plc_and_facility_limits(limit):
    sim = Simulator()
    command(sim, 'start')
    command(sim, 'limits', plc_power_limit_w=limit)
    assert sim.ac_kw*1000 <= limit+1e-6
    assert sim.charging
    command(sim, 'limits', grid_power_limit_kw=10, facility_load_kw=8)
    assert sim.ac_kw <= 2+1e-6
    command(sim, 'limits', plc_power_limit_w=65535, grid_power_limit_kw=0)
    assert sim.ac_kw == pytest.approx(0)
    assert sim.plc_power_limit_w is None


@pytest.mark.parametrize('voltage',[24,36,48,80,96])
@pytest.mark.parametrize('chemistry',['Li-Ion','TPPL','Flooded Lead-Acid'])
def test_profiles_and_full_battery(voltage,chemistry):
    sim = Simulator(Setup(voltage=voltage, chemistry=chemistry, starting_soc=85))
    command(sim, 'start')
    assert sim.stage == ('GASSING_CV' if chemistry == 'Flooded Lead-Acid' else 'ABSORPTION_CV')
    assert sim.dc_voltage == pytest.approx(sim.cv_voltage)
    assert 0 < sim.dc_current <= sim.max_dc_current
    if chemistry == 'Flooded Lead-Acid':
        sim.soc = 96
        sim.recalculate()
        assert sim.stage == 'FINISH_CC'
        assert sim.dc_current <= 24
    sim.soc = 99.95
    sim.tick()
    assert sim.complete and not sim.charging and sim.soc == 100
    assert sim.snapshot()['led'] == 'green' and sim.dc_kw == 0


def test_deterministic_substeps_and_thermal_cooling():
    a, b = Simulator(), Simulator()
    for sim in (a,b):
        command(sim, 'start')
        for _ in range(600):
            sim.tick()
    assert a.snapshot() == b.snapshot()
    assert a.modules[0].temp_c > a.setup.ambient_c
    hot = a.modules[0].temp_c
    command(a, 'stop')
    for _ in range(100):
        a.tick()
    assert a.modules[0].temp_c < hot
    assert math.isfinite(a.soc)


def test_configure_guard_and_bounds():
    sim = Simulator()
    command(sim, 'start')
    with pytest.raises(ValueError):
        command(sim, 'configure', setup=Setup(voltage=80))
    with pytest.raises(ValueError):
        Command(action='limits', grid_power_limit_kw=float('nan'))
    with pytest.raises(ValueError):
        Setup(module_count=4)
    command(sim, 'stop')
    command(sim, 'configure', setup=Setup(voltage=80, module_count=1))
    assert len(sim.modules) == 1 and sim.setup.voltage == 80


def test_synthetic_can_matches_registers():
    sim = Simulator()
    command(sim, 'start')
    snapshot = sim.snapshot()
    data = bytes.fromhex(snapshot['can_frames'][0]['data'])
    assert int.from_bytes(data[2:4], 'little') == snapshot['registers'][1]
    assert int.from_bytes(data[4:6], 'little') == snapshot['registers'][2]
