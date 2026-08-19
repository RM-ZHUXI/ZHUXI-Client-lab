import { describe, expect, it } from 'vitest'
import { DEFAULT_MQTT_CONFIG, DEFAULT_UDP_CONFIG } from '../../components/Dashboard/constants'
import { parseTopicType, type MessageType } from '../../utils/mqtt_protocol'
import {
  SEASON_2026_MESSAGE_TYPE_BY_NAME,
  season2026
} from '../season2026'

const EXPECTED_TOPICS = [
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
] as const

const EXPECTED_MESSAGE_TYPES = {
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
} as const satisfies Readonly<Record<string, MessageType>>

describe('season2026 protocol profile', () => {
  it('preserves all 26 default MQTT topics in order without duplicates', () => {
    expect(season2026.mqtt.topics).toHaveLength(26)
    expect(season2026.mqtt.topics).toEqual(EXPECTED_TOPICS)
    expect(new Set(season2026.mqtt.topics).size).toBe(26)
  })

  it('preserves MQTT and UDP endpoints', () => {
    expect(season2026.mqtt).toMatchObject({
      brokerUrl: 'mqtt://192.168.12.1:3333',
      port: 3333
    })
    expect(season2026.udp).toEqual({ bindHost: '0.0.0.0', port: 3334 })
  })

  it('preserves every direct message-name mapping', () => {
    expect(SEASON_2026_MESSAGE_TYPE_BY_NAME).toEqual(EXPECTED_MESSAGE_TYPES)

    for (const [messageName, messageType] of Object.entries(EXPECTED_MESSAGE_TYPES)) {
      expect(parseTopicType(messageName)).toBe(messageType)
    }
  })

  it('preserves prefixed and legacy topic parsing', () => {
    expect(parseTopicType('rm_client_down.GameStatus')).toBe('game_status')
    expect(parseTopicType('prefix/GameStatus')).toBe('game_status')
    expect(parseTopicType('/robot/dynamic')).toBe('robot_dynamic_status')
    expect(parseTopicType('unknown')).toBe('unknown')
  })

  it('keeps existing Dashboard compatibility exports unchanged', () => {
    expect(DEFAULT_MQTT_CONFIG).toMatchObject({
      brokerUrl: 'mqtt://192.168.12.1:3333',
      port: 3333
    })
    expect(DEFAULT_MQTT_CONFIG.topics).toEqual(EXPECTED_TOPICS)
    expect(DEFAULT_UDP_CONFIG).toMatchObject({ host: '0.0.0.0', port: 3334 })
  })

  it('freezes the profile and all nested protocol-owned data', () => {
    expect(Object.isFrozen(season2026)).toBe(true)
    expect(Object.isFrozen(season2026.mqtt)).toBe(true)
    expect(Object.isFrozen(season2026.mqtt.topics)).toBe(true)
    expect(Object.isFrozen(season2026.udp)).toBe(true)
    expect(Object.isFrozen(season2026.messageTypeByName)).toBe(true)
  })
})
