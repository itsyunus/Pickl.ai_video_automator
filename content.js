console.log("Video Automator Extension Loaded on " + window.location.href);

let isRunning = false;
let processedVideos = new Set();

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "complete_all_videos") {
        console.log("Received complete_all_videos request");
        if (!isRunning) {
            isRunning = true;
            startAutomation();
            sendResponse({ status: "started" });
        } else {
            sendResponse({ status: "already_running" });
        }
    } else if (request.action === "stop_automation") {
        console.log("Stopping automation...");
        isRunning = false;
        window.postMessage({ type: "STOP_TURBO_HACK" }, "*");
        sendResponse({ status: "stopped" });
        chrome.runtime.sendMessage({ action: "automation_stopped" });

    } else if (request.action === "run_diagnostics") {
        const diagnosis = getPageDiagnostics();
        console.log("Diagnostics:", diagnosis);
        sendResponse({ diagnosis: diagnosis });
    } else if (request.action === "scrape_zee5_content") {
        console.log("Received scrape_zee5_content request");
        scrapeZee5().then(count => {
            sendResponse({ status: "done", count: count });
        });
        return true; // Keep channel open for async response if needed (though we respond after promise)
    }
    return true;
});

async function scrapeZee5() {
    console.log("Scraping started...");

    // 1. Auto-scroll to trigger lazy loading (scroll 5 times)
    for (let i = 0; i < 5; i++) {
        window.scrollTo(0, document.body.scrollHeight);
        await new Promise(r => setTimeout(r, 1500));
    }

    // 2. Collect Content Links
    // Zee5 content URLs typically contain '/details/'
    const links = Array.from(document.querySelectorAll('a[href*="/details/"]'));
    const uniqueContent = new Map();

    links.forEach(link => {
        const url = link.href;
        // Clean URL to base content URL (remove query params if any)
        const cleanUrl = url.split('?')[0];

        // Extract title: prefer title attribute, then valid innerText
        let title = link.getAttribute('title') || link.getAttribute('aria-label') || link.innerText;
        title = title ? title.trim().replace(/[\r\n]+/g, ' ') : '';

        // Only add if we have a title and it looks like a content URL
        if (title && cleanUrl.length > 20) {
            if (!uniqueContent.has(cleanUrl)) {
                uniqueContent.set(cleanUrl, title);
            }
        }
    });

    console.log(`Found ${uniqueContent.size} unique items.`);

    if (uniqueContent.size === 0) {
        alert("No content found! Make sure you are on a category page (e.g., Movies, TV Shows).");
        return 0;
    }

    // 3. Convert to CSV
    let csvContent = "data:text/csv;charset=utf-8,Title,URL\n";
    uniqueContent.forEach((title, url) => {
        // Escape quotes in title
        const safeTitle = `"${title.replace(/"/g, '""')}"`;
        csvContent += `${safeTitle},${url}\n`;
    });

    // 4. Download
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "zee5_content.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    return uniqueContent.size;
}

// Listen for TURBO progress events from inject.js and forward to popup
window.addEventListener("message", (event) => {
    if (event.data && event.data.type && event.data.type.startsWith("TURBO_")) {
        // Forward to popup via chrome.runtime
        chrome.runtime.sendMessage(event.data);
    }
});

function getPageDiagnostics() {
    const btns = Array.from(document.querySelectorAll('button, a, div[role="button"], span')).filter(b => {
        const t = b.innerText ? b.innerText.trim().toLowerCase() : '';
        return t.length > 0 && t.length < 30; // meaningful text
    }).map(b => ({
        text: b.innerText.trim(),
        tag: b.tagName,
        className: b.className,
        id: b.id
    }));

    return {
        url: window.location.href,
        title: document.title,
        buttons_found: btns.length,
        potential_next_buttons: btns.filter(b => {
            const t = b.text.toLowerCase();
            return t.includes('next') || t.includes('complete') || t.includes('continue') || t.includes('finish');
        }),
        videos: document.querySelectorAll('video').length,
        iframes: document.querySelectorAll('iframe').length
    };
}

async function startAutomation() {
    console.log("Starting automation loop...");

    while (isRunning) {
        try {
            // 1. Handle Video
            const videoHacked = await handleVideo();

            // 2. Find and Click Next/Complete
            const navigated = await findAndClickNext();

            if (!navigated) {
                if (videoHacked) {
                    console.log("Video finished, but finding 'Next' button failed. Retrying in 2s...");
                } else {
                    console.log("No video to watch and no 'Next' button found. Waiting...");
                }

                await new Promise(r => setTimeout(r, 2000));

                // Debug: Log potential buttons every time we fail to navigate after a video or randomly if stuck
                if (videoHacked || Math.random() < 0.05) {
                    console.log("DIAGNOSTICS (Copy this):", JSON.stringify(getPageDiagnostics(), null, 2));
                }
            } else {
                // Navigated successfully, clear processed list if it's a new page (though content script usually reloads)
                // But if SPA, we might need to be careful.
            }

            if (!navigated && videoHacked) {
                await new Promise(r => setTimeout(r, 1000));
            }

        } catch (e) {
            console.error("Automation error:", e);
            // Wait a bit before retrying to avoid tight loops on error
            await new Promise(r => setTimeout(r, 2000));
        }
    }
}

async function handleVideo() {
    const videos = document.querySelectorAll('video');
    let hackedAny = false;

    // Trigger the Turbo Hacker in the MAIN world
    // We send a message and wait for response
    if (videos.length > 0) {
        console.log("Content Script: Requesting Turbo Hack...");

        window.postMessage({ type: "RUN_TURBO_HACK" }, "*");

        // Wait for completion signal from inject.js
        await new Promise(resolve => {
            const handler = (event) => {
                if (event.data.type === "TURBO_HACK_DONE") {
                    console.log("Content Script: Turbo Hack Completed.");
                    window.removeEventListener("message", handler);
                    resolve();
                }
            };
            window.addEventListener("message", handler);

            // Timeout safety (30s max for long videos just in case)
            setTimeout(() => {
                window.removeEventListener("message", handler);
                resolve();
            }, 30000);
        });

        hackedAny = true;
    }

    return hackedAny;
}

async function findAndClickNext() {
    console.log("Looking for 'Complete and Continue' button...");

    // Specific text from screenshot
    const exactButtons = Array.from(document.querySelectorAll('button, a, div, span')).filter(el => {
        const text = el.innerText ? el.innerText.trim().toLowerCase() : '';
        return text === 'complete and continue' || text === 'complete & continue';
    });

    if (exactButtons.length > 0) {
        console.log("Found exact button:", exactButtons[0]);
        exactButtons[0].click();
        await new Promise(r => setTimeout(r, 3000));
        return true;
    }

    // Fallback to broader search
    const potentialButtons = [
        ...Array.from(document.querySelectorAll('button, a, div[role="button"]')).filter(el => {
            const text = el.innerText ? el.innerText.toLowerCase().trim() : '';
            return text.includes('complete and continue') || text === 'next';
        }),
        ...document.querySelectorAll('.next-item-btn'),
        ...document.querySelectorAll('.enc-prev-next .next')
    ];

    const visibleButtons = potentialButtons.filter(btn => {
        return btn.offsetParent !== null && !btn.disabled;
    });

    if (visibleButtons.length > 0) {
        const btn = visibleButtons[0];
        console.log("Clicking Next/Complete button (heuristic):", btn);
        btn.click();
        await new Promise(r => setTimeout(r, 3000));
        return true;
    }

    return false;
}

// Simulate active user to prevent idle detection
setInterval(() => {
    if (!isRunning) return;

    // Dispatch mouse move
    const moveEvent = new MouseEvent('mousemove', {
        view: window,
        bubbles: true,
        cancelable: true,
        clientX: Math.random() * window.innerWidth,
        clientY: Math.random() * window.innerHeight
    });
    document.dispatchEvent(moveEvent);

    // Dispatch key press occasionally
    if (Math.random() < 0.3) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }));
    }
}, 5000);

