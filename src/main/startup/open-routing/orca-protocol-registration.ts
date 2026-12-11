import type { App } from 'electron'

/**
 * Registers `kvax-agent://` on packaged Windows desktop launches so dev, test, and serve
 * runs never take over the machine's handler.
 */
export function registerOrcaProtocolClient(
  app: Pick<App, 'isPackaged' | 'isDefaultProtocolClient' | 'setAsDefaultProtocolClient'>,
  options: { platform: NodeJS.Platform; desktopLaunch: boolean }
): boolean {
  if (options.platform !== 'win32' || !app.isPackaged || !options.desktopLaunch) {
    return false
  }
  if (app.isDefaultProtocolClient('kvax-agent')) {
    return false
  }
  try {
    return app.setAsDefaultProtocolClient('kvax-agent')
  } catch (error) {
    console.warn('[protocol] Failed to register kvax-agent:// links:', error)
    return false
  }
}
