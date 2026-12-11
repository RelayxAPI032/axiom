import type { App } from 'electron'

const AXIOM_PROTOCOL = 'axiom-agent'

/**
 * Registers `axiom-agent://` on packaged Windows desktop launches so dev, test, and serve
 * runs never take over the machine's handler.
 */
export function registerOrcaProtocolClient(
  app: Pick<App, 'isPackaged' | 'isDefaultProtocolClient' | 'setAsDefaultProtocolClient'>,
  options: { platform: NodeJS.Platform; desktopLaunch: boolean }
): boolean {
  if (options.platform !== 'win32' || !app.isPackaged || !options.desktopLaunch) {
    return false
  }
  if (app.isDefaultProtocolClient(AXIOM_PROTOCOL)) {
    return false
  }
  try {
    return app.setAsDefaultProtocolClient(AXIOM_PROTOCOL)
  } catch (error) {
    console.warn(`[protocol] Failed to register ${AXIOM_PROTOCOL}:// links:`, error)
    return false
  }
}
