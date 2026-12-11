const { contextBridge, ipcRenderer } = require('electron')

const prefix = '--copis-bot-origin='
const origin = process.argv.find(value => value.startsWith(prefix))?.slice(prefix.length)
if (process.isMainFrame && origin && location.origin === origin) {
  contextBridge.exposeInMainWorld('dsBotApp', {
    ready: () => ipcRenderer.send('copis-bot:ready'),
    returnToCreation: () => ipcRenderer.send('copis-bot:return-to-creation'),
  })

  if (process.platform !== 'linux') {
    const markTitlebar = () => {
      document.documentElement.dataset.windowsTitlebar = ''
      document.documentElement.style.setProperty('--bt-titlebar-h', '52px')
      document.documentElement.style.setProperty('--bt-chrome-top', '0px')
    }
    window.addEventListener('DOMContentLoaded', markTitlebar, { once: true })
    ipcRenderer.on('copis-bot:fullscreen', (_event, full) => {
      if (full) document.documentElement.dataset.fullscreen = 'true'
      else delete document.documentElement.dataset.fullscreen
    })
  }
}
