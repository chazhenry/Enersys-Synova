import asyncio
from pymodbus.client import AsyncModbusTcpClient
from modbus_bridge import ModbusBridge
from physics import Command, Simulator


def test_real_modbus_tcp_reads_writes_and_faults():
    async def run():
        sim = Simulator()
        bridge = ModbusBridge(sim, port=0)
        await bridge.start()
        port = bridge.server.transport.sockets[0].getsockname()[1]
        client = AsyncModbusTcpClient('127.0.0.1', port=port)
        try:
            assert await client.connect()
            sim.command(Command(action='start'))
            result = await client.read_holding_registers(0, count=10, device_id=1)
            assert not result.isError() and result.registers == sim.snapshot()['registers']
            result = await client.write_register(9, 8000, device_id=1)
            assert not result.isError() and sim.ac_kw <= 8+1e-6
            await client.write_registers(9, [0], device_id=1)
            assert sim.dc_kw < 1e-6 and sim.charging
            await client.write_register(9, 65535, device_id=1)
            assert sim.dc_kw > 8 and sim.plc_power_limit_w is None
            sim.command(Command(action='fault', fault='module_1'))
            result = await client.read_holding_registers(0, count=1, device_id=1)
            assert result.registers == [2]
            result = await client.write_register(0, 0, device_id=1)
            assert result.isError()
            result = await client.write_registers(8, [10, 20], device_id=1)
            assert result.isError() and sim.plc_power_limit_w is None
            result = await client.read_holding_registers(10, count=1, device_id=1)
            assert result.isError()
        finally:
            client.close()
            await bridge.stop()
    asyncio.run(run())
