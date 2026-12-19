export interface User {id: number; email: string; fname: string; lname: string; loginCount: number}
export interface Session {user: User; token: string; expiresAt: number}
export interface Setup {voltage: 24|36|48|80|96; capacity_ah: number; chemistry: 'Li-Ion'|'TPPL'|'Flooded Lead-Acid'; starting_soc: number; module_count: number; module_kw: number; rated_current: number; ambient_c: number}
export interface PowerModule {id: number; status: 'ONLINE'|'FAULT'|'OFFLINE'|'REMOVED'; temp_c: number; output_kw: number; fan_rpm: number}
export const moduleStatus = {ONLINE:'Online', FAULT:'Faulted', OFFLINE:'Stopped', REMOVED:'Removed'} as const;
export interface LogEntry {id: number; t: number; kind: string; text: string; acknowledged: boolean}
export interface CanFrame {id: string; dlc: number; data: string; t: number}
export interface Telemetry {
  critical: boolean; cv_voltage: number; effective_ac_limit_kw: number; event_id: number;
  session_id: number; tick: number; sim_time: number; dt: number; multiplier: 1|10|60; setup: Setup; modules: PowerModule[];
  charging: boolean; complete: boolean; stage: string; system_state: number; led: string;
  soc: number; v_oc: number; r_int: number; dc_voltage: number; dc_current: number; dc_kw: number;
  ac_kw: number; kwh: number; ac_kwh: number; heat_w: number; btu_hr: number; efficiency_pct: number;
  charge_seconds: number; max_dc_current: number; available_kw: number; grid_power_limit_kw: number;
  facility_load_kw: number; plc_power_limit_w: number|null; fault_mask: number; faults: Record<string,boolean>;
  registers: number[]; can_frames: CanFrame[]; events: LogEntry[];
}
export interface SimCommand {action: string; [key: string]: unknown}
export interface ChatReply {reply: string; reply_id: string; provider: string; actions: SimCommand[]; errors: string[]; state: Telemetry}
export const defaultSetup: Setup = {voltage:48, capacity_ah:600, chemistry:'Li-Ion', starting_soc:25, module_count:3, module_kw:5, rated_current:300, ambient_c:25};
