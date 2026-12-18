"""Modbus TCP: unit 1, zero-based wire addresses, 40001 display convention.

Only holding register 40010 is writable. 0 W pauses power delivery; 65535
releases PLC override. The bridge and physics share one asyncio event loop.
"""
from pymodbus.datastore import ModbusDeviceContext, ModbusServerContext
from pymodbus.server import ModbusTcpServer
from pymodbus.constants import ExcCodes
from physics import Command, Simulator


class LiveDevice(ModbusDeviceContext):
    def __init__(self, sim: Simulator):
        super().__init__()
        self.sim = sim

    def getValues(self, func_code, address, count=1):
        if func_code not in (3, 6, 16, 23) or address < 0 or address+count > 10:
            return ExcCodes.ILLEGAL_ADDRESS
        return self.sim.snapshot()['registers'][address:address+count]

    def setValues(self, func_code, address, values):
        if func_code not in (6, 16) or address != 9 or len(values) != 1:
            return ExcCodes.ILLEGAL_ADDRESS
        self.sim.command(Command(action='limits', plc_power_limit_w=values[0]))


class ModbusBridge:
    def __init__(self, sim, host='127.0.0.1', port=5020):
        self.device = LiveDevice(sim)
        self.context = ModbusServerContext(devices={1: self.device}, single=False)
        self.server = ModbusTcpServer(self.context, address=(host, port))
        self.port = port

    async def start(self):
        # Await binding before reporting API startup as successful.
        await self.server.serve_forever(background=True)

    async def stop(self):
        await self.server.shutdown()
