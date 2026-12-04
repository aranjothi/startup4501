// Web demo entry: install the chrome.* shim before the background logic and app load.
import './chromeShim.js'
import '../background/index.js'
import '../main.jsx'
import './mobile.css'

// The extension starts hunger decay on install; do the same once per page load.
chrome.alarms.create('hungerDecay', { periodInMinutes: 1 })
