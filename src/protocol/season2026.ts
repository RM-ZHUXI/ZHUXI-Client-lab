import type { MessageType } from '../utils/mqtt_protocol'
import type { SeasonProtocolProfile } from './SeasonProtocolProfile'

const MQTT_TOPICS = Object.freeze([
  'GameStatus',
  'GlobalUnitStatus',
  'GlobalLogisticsStatus',
  'GlobalSpecialMechanism',
  'Event',
  'RobotInjuryStat',
  'RobotRespawnStatus',
  'RobotStaticStatus',
  'RobotDynamicStatus',
  'RobotModuleStatus',
  'RobotPosition',
  'Buff',
  'PenaltyInfo',
  'RobotPathPlanInfo',
  'RadarInfoToClient',
  'CustomByteBlock',
  'TechCoreMotionStateSync',
  'RobotPerformanceSelectionSync',
  'DeployModeStatusSync',
  'RuneStatusSync',
  'SentryStatusSync',
  'DartSelectTargetStatusSync',
  'SentryCtrlResult',
  'AirSupportStatusSync',
  'MapClickInfoNotify',
  'CommonCommand'
] as const)

export const SEASON_2026_MESSAGE_TYPE_BY_NAME = Object.freeze({
  KeyboardMouseControl: 'remote_control',
  CustomControl: 'custom_byte_block',
  RemoteControl: 'remote_control',
  MapClickInfo: 'map_click_info_notify',
  MapClickInfoNotify: 'map_click_info_notify',
  AssemblyCommand: 'assembly_command',
  RobotPerformanceSelectionCommand: 'robot_performance_selection_command',
  HeroDeployModeEventCommand: 'hero_deploy_mode_event_command',
  RuneActivateCommand: 'rune_activate_command',
  DartCommand: 'dart_command',
  SentryCtrlCommand: 'guard_ctrl_command',
  GuardCtrlCommand: 'guard_ctrl_command',
  AirSupportCommand: 'air_support_command',
  CommonCommand: 'common_command',
  GameStatus: 'game_status',
  GlobalUnitStatus: 'global_unit_status',
  GlobalLogisticsStatus: 'global_logistics_status',
  GlobalSpecialMechanism: 'global_special_mechanism',
  Event: 'event',
  RobotInjuryStat: 'robot_injury_stat',
  RobotRespawnStatus: 'robot_respawn_status',
  RobotStaticStatus: 'robot_static_status',
  RobotDynamicStatus: 'robot_dynamic_status',
  RobotModuleStatus: 'robot_module_status',
  RobotPosition: 'robot_position',
  Buff: 'buff',
  PenaltyInfo: 'penalty_info',
  RobotPathPlanInfo: 'robot_path_plan_info',
  RadarInfoToClient: 'rader_info_to_client',
  RaderInfoToClient: 'rader_info_to_client',
  CustomByteBlock: 'custom_byte_block',
  TechCoreMotionStateSync: 'tech_core_motion_state_sync',
  RobotPerformanceSelectionSync: 'robot_performance_selection_sync',
  DeployModeStatusSync: 'deploy_mode_status_sync',
  RuneStatusSync: 'rune_status_sync',
  SentryStatusSync: 'sentinel_status_sync',
  SentinelStatusSync: 'sentinel_status_sync',
  DartSelectTargetStatusSync: 'dart_select_target_status_sync',
  SentryCtrlResult: 'guard_ctrl_result',
  GuardCtrlResult: 'guard_ctrl_result',
  AirSupportStatusSync: 'air_support_status_sync'
} as const satisfies Readonly<Record<string, MessageType>>)

const mqtt = Object.freeze({
  brokerUrl: 'mqtt://192.168.12.1:3333',
  port: 3333,
  topics: MQTT_TOPICS
})

const udp = Object.freeze({
  bindHost: '0.0.0.0',
  port: 3334
})

export const season2026 = Object.freeze({
  id: '2026',
  mqtt,
  udp,
  messageTypeByName: SEASON_2026_MESSAGE_TYPE_BY_NAME
} as const satisfies SeasonProtocolProfile)
