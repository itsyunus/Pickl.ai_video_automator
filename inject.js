// This script runs in the 'MAIN' world
(function () {
    console.log("Video Automator: Injecting Turbo Hacker v1.3... (Iframe: " + (window.self !== window.top) + ")");

    // --- 1. Visibility Spoofing ---
    try {
        Object.defineProperty(document, 'hidden', { get: () => false, configurable: true });
        Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true });

        const originalAddEventListener = document.addEventListener;
        document.addEventListener = function (type, listener, options) {
            if (type === 'visibilitychange' || type === 'blur' || type === 'mozvisibilitychange') return;
            return originalAddEventListener.call(document, type, listener, options);
        };
    } catch (e) { }

    // --- 2. Direct API Hacker (The "God Mode") ---
    let shouldStop = false;

    window.stopTurboHack = function () {
        console.log("Turbo Hacker: Stop requested.");
        shouldStop = true;
    };

    window.hackCurrentVideo = async function () {
        shouldStop = false;
        console.log("⚡ Turbo Hacker: Starting TURBO Mode...");

        // 1. Get Context
        const urlParts = window.location.pathname.split('/');
        const courseIdIndex = urlParts.indexOf('courses') + 1;
        const courseId = (courseIdIndex > 0 && courseIdIndex < urlParts.length) ? urlParts[courseIdIndex] : null;

        const selectedItem = document.querySelector(".selected");
        const itemId = selectedItem ? selectedItem.getAttribute("data-id") : null;

        if (!courseId || !itemId) {
            console.error("Turbo Hacker: Could not find Course ID or Item ID.", { courseId, itemId });
            window.postMessage({ type: "TURBO_ERROR", message: "Could not find video context" }, "*");
            return "error_no_ids";
        }

        const video = document.querySelector('video');
        const duration = video ? (video.duration || 600) : 600;

        console.log(`⚡ Target -> Course: ${courseId}, Item: ${itemId}, Duration: ${Math.round(duration)}s`);

        // ENHANCED: 20x speed (was 10x) - 20 seconds credited per second
        const chunkSize = 20;
        const delay = 500; // Faster polling (0.5s instead of 1s)

        let currentProgress = video ? video.currentTime : 0;
        const iterations = Math.ceil((duration - currentProgress) / chunkSize);

        console.log(`⚡ Will complete in ~${Math.ceil(iterations * delay / 1000)}s (TURBO 20x)`);

        // Report start
        window.postMessage({
            type: "TURBO_PROGRESS",
            progress: 0,
            total: duration,
            message: "Starting..."
        }, "*");

        for (let i = 0; i < iterations; i++) {
            if (shouldStop) {
                console.log("⚡ Stopped by user.");
                window.postMessage({ type: "TURBO_STOPPED" }, "*");
                return "stopped";
            }

            currentProgress += chunkSize;
            if (currentProgress > duration) currentProgress = duration;

            // Update video position for visual feedback
            if (video) video.currentTime = currentProgress;

            // Report progress
            const percent = Math.min(100, Math.round((currentProgress / duration) * 100));
            window.postMessage({
                type: "TURBO_PROGRESS",
                progress: currentProgress,
                total: duration,
                percent: percent,
                message: `${percent}% complete`
            }, "*");

            const payload = {
                itemId: itemId,
                time: chunkSize,
                watchedVideoDuration: currentProgress,
                videoSeekTime: 0
            };

            // Use native postData
            if (window.postData && window.ctx !== undefined) {
                const url = window.ctx + "/courses/" + courseId + "/time/update";
                window.postData({ url, data: payload, success: () => { }, error: () => { } }, {});
            } else {
                // Fallback fetch
                try {
                    await fetch(`/courses/${courseId}/time/update`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json;charset=UTF-8' },
                        body: JSON.stringify(payload)
                    });
                } catch (e) { }
            }

            await new Promise(r => setTimeout(r, delay));
        }

        // Finalize
        if (!shouldStop) {
            console.log("⚡ Video complete! Enabling next...");

            // Enable next item via API
            if (window.coursePlayer && window.coursePlayer.enableNextCourseItem) {
                window.coursePlayer.enableNextCourseItem(itemId);
            }

            // Report completion
            window.postMessage({
                type: "TURBO_COMPLETE",
                message: "Video completed!",
                timeSaved: Math.round(duration)
            }, "*");

            // AUTO-CLICK NEXT BUTTON after short delay
            setTimeout(() => {
                const nextBtn = document.querySelector('.next-item, .btn-next, [class*="next"], button:contains("Next")') ||
                    [...document.querySelectorAll('button, a')].find(el =>
                        el.textContent?.toLowerCase().includes('next') &&
                        !el.textContent?.toLowerCase().includes('previous')
                    );
                if (nextBtn && !nextBtn.disabled) {
                    console.log("⚡ Auto-clicking Next button...");
                    nextBtn.click();
                }
            }, 1000);

            return "done";
        }
        return "stopped";
    };


    // --- 3. Message Listener for Commands from content.js ---
    window.addEventListener("message", async (event) => {
        if (event.data && event.data.type === "STOP_TURBO_HACK") {
            window.stopTurboHack();
        }

        // THIS WAS MISSING - Handle the RUN_TURBO_HACK message from content.js
        if (event.data && event.data.type === "RUN_TURBO_HACK") {
            console.log("⚡ Turbo Hacker: Received RUN_TURBO_HACK command");
            const result = await window.hackCurrentVideo();
            console.log("⚡ Turbo Hacker: Finished with result:", result);
            window.postMessage({ type: "TURBO_HACK_DONE", result: result }, "*");
        }
    });

    console.log("Video Automator: Ready! Use hackCurrentVideo() to skip the current video.");

})();



