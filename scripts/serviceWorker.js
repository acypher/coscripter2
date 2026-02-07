browser = chrome || browser;  // Ensures compatibility between Firefox and Chrome

// ***************  Open sidePanel on clicked icon ************
// Open the side panel when Coscripter's action icon is clicked in the toolbar
let sidePanel = browser.sidePanel;
sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((error) => console.error(error));

// A goto command changed the contents of the window, 
// so run stepExecutedCallback in runnerPanel.js
// BUT you'll need lots of preserved state, so use storage
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'followUp') {
        // Store the URL and follow-up action
        chrome.storage.local.set({ followUpUrl: message.url, followUpAction: message.followUpAction });
    }
});

