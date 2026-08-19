export interface SeasonProtocolProfile {
  readonly id: string
  readonly mqtt: {
    readonly brokerUrl: string
    readonly port: number
    readonly topics: readonly string[]
  }
  readonly udp: {
    readonly bindHost: string
    readonly port: number
  }
  readonly messageTypeByName: Readonly<Record<string, string>>
}
