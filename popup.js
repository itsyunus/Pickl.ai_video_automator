document.addEventListener('DOMContentLoaded', () => {
    const completeBtn = document.getElementById('completeBtn');
    const stopBtn = document.getElementById('stopBtn');
    const progressBar = document.getElementById('progressBar');
    const timeCounter = document.getElementById('timeCounter');
    const statusMsg = document.createElement('div');
    statusMsg.style.textAlign = 'center';
    statusMsg.style.marginTop = '10px';
    statusMsg.style.fontSize = '12px';
    document.body.appendChild(statusMsg);

    // Add Diagnostics Button
    const diagBtn = document.createElement('button');
    diagBtn.textContent = 'Debug Page';
    diagBtn.style.marginTop = '10px';
    diagBtn.style.backgroundColor = '#666';
    diagBtn.style.fontSize = '12px';
    document.body.appendChild(diagBtn);

    // Load saved state
    chrome.storage.local.get(['progress', 'timeSaved'], (result) => {
        if (result.progress) {
            updateProgress(result.progress);
        }
        if (result.timeSaved) {
            updateTime(result.timeSaved);
        }
    });

    completeBtn.addEventListener('click', async () => {
        completeBtn.disabled = true;
        completeBtn.textContent = '⚡ Starting...';
        statusMsg.textContent = 'Initializing...';

        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

        if (tab) {
            chrome.tabs.sendMessage(tab.id, { action: "complete_all_videos" }, (response) => {
                if (chrome.runtime.lastError) {
                    console.error(chrome.runtime.lastError);
                    statusMsg.textContent = 'Error: Refresh page & try again.';
                    completeBtn.disabled = false;
                    completeBtn.textContent = '⚡ Skip Video';
                    return;
                }

                if (response && response.status === "started") {
                    statusMsg.textContent = 'Automation started...';
                } else if (response && response.status === "already_running") {
                    statusMsg.textContent = 'Already running.';
                }
            });
        }
    });

    stopBtn.addEventListener('click', async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab) {
            chrome.tabs.sendMessage(tab.id, { action: "stop_automation" }, (response) => {
                statusMsg.textContent = 'Stopped.';
                completeBtn.disabled = false;
                completeBtn.textContent = '⚡ Skip Video';
            });
        }
    });

    const scrapeBtn = document.getElementById('scrapeBtn');
    scrapeBtn.addEventListener('click', async () => {
        scrapeBtn.disabled = true;
        scrapeBtn.textContent = '📥 Scraping...';
        statusMsg.textContent = 'Scrolling & Scraping...';

        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab) {
            chrome.tabs.sendMessage(tab.id, { action: "scrape_zee5_content" }, (response) => {
                if (chrome.runtime.lastError) {
                    console.error("Scrape error:", chrome.runtime.lastError);
                    statusMsg.textContent = 'Failed: Please reload the Zee5 page.';
                    scrapeBtn.disabled = false;
                    scrapeBtn.textContent = '📥 Scrape Zee5';
                } else {
                    statusMsg.textContent = 'Scraping started. Wait for download.';
                }
            });
        }
    });

    diagBtn.addEventListener('click', async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab) {
            chrome.tabs.sendMessage(tab.id, { action: "run_diagnostics" }, (response) => {
                if (chrome.runtime.lastError) {
                    statusMsg.textContent = "Error: content script not loaded.";
                } else {
                    console.log(response.diagnosis);
                    statusMsg.textContent = "Logs sent to Console (F12).";
                }
            });
        }
    });

    function updateProgress(percent) {
        progressBar.style.width = `${percent}%`;
        progressBar.textContent = percent > 5 ? `${percent}%` : '';
        progressBar.style.display = 'flex';
        progressBar.style.alignItems = 'center';
        progressBar.style.justifyContent = 'center';
        progressBar.style.color = 'white';
        progressBar.style.fontSize = '10px';
    }

    function updateTime(seconds) {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = Math.floor(seconds % 60);
        timeCounter.textContent = `Time Saved: ${pad(h)}:${pad(m)}:${pad(s)}`;
    }

    function pad(num) {
        return num.toString().padStart(2, '0');
    }

    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        // Handle TURBO events from inject.js via content.js
        if (request.type === "TURBO_PROGRESS") {
            updateProgress(request.percent || 0);
            statusMsg.textContent = request.message || "Processing...";
            completeBtn.textContent = `${request.percent}%`;
        }
        if (request.type === "TURBO_COMPLETE") {
            updateProgress(100);
            statusMsg.textContent = `✅ Done! Saved ${request.timeSaved}s`;
            completeBtn.disabled = false;
            completeBtn.textContent = '⚡ Skip Video';
            // Update total time saved
            chrome.storage.local.get(['timeSaved'], (res) => {
                const newTotal = (res.timeSaved || 0) + (request.timeSaved || 0);
                updateTime(newTotal);
                chrome.storage.local.set({ timeSaved: newTotal });
            });
        }
        if (request.type === "TURBO_STOPPED") {
            statusMsg.textContent = "Stopped.";
            completeBtn.disabled = false;
            completeBtn.textContent = '⚡ Skip Video';
        }
        if (request.type === "TURBO_ERROR") {
            statusMsg.textContent = `❌ ${request.message}`;
            completeBtn.disabled = false;
            completeBtn.textContent = '⚡ Skip Video';
        }

        // Legacy handlers
        if (request.action === "update_progress") {
            chrome.storage.local.get(['timeSaved'], (res) => {
                let newTotal = (res.timeSaved || 0) + request.timeSaved;
                updateTime(newTotal);
                chrome.storage.local.set({ timeSaved: newTotal });
            });
        }

        if (request.action === "SCRAPE_PROGRESS") {
            statusMsg.textContent = `Found ${request.count} items... (Scanning)`;
            scrapeBtn.textContent = `Inbox (${request.count})`;
        }

        if (request.action === "automation_complete") {
            statusMsg.textContent = "Video Completed!";
            completeBtn.disabled = false;
            completeBtn.textContent = '⚡ Skip Video';
        }
        if (request.action === "automation_stopped") {
            statusMsg.textContent = "Stopped.";
            completeBtn.disabled = false;
            completeBtn.textContent = '⚡ Skip Video';
        }
    });
});
