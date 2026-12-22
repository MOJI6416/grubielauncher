import { adoptSurvivingGames, closeGame } from '../utilities/game'
import { handleSafe } from '../utilities/ipc'
import { gameRuntime } from '../utilities/runtime'
import type { IRunningGame } from '@/types/Console'

export function registerGameIpc() {
  const adoption = adoptSurvivingGames().catch((error) =>
    console.error('[game] could not look for running games:', error),
  )

  handleSafe<boolean>('game:closeGame', false, async (_event, versionName: string, instance: number) => {
    await closeGame(versionName, instance)
    return true
  })

  handleSafe<IRunningGame[]>('game:listRunning', [], async () => {
    await adoption
    return [...gameRuntime.processes.values()]
      .filter((record) => record.process.exitCode === null)
      .map(({ versionName, instance, startedAt }) => ({
        versionName,
        instance,
        startedAt: startedAt ?? Date.now(),
      }))
  })
}
