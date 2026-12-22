export interface IConsole {
  versionName: string
  instance: number
  status: 'running' | 'stopped' | 'error'
  startTime: number
  trackStatistics?: boolean
  account?: string
  messages: IConsoleMessage[]
  publicAddress?: string
}

export interface IRunningGame {
  versionName: string
  instance: number
  startedAt: number
}

export interface IConsoleMessage {
  type: 'info' | 'error' | 'success'
  message: string
  tips: string[]
}

export interface IConsoles {
  consoles: IConsole[]
}
