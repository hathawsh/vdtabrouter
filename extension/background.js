// Keep track of tabs we are actively routing to prevent infinite loops
const routingTabs = new Set();

browser.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
    // 1. Wait until a concrete URL is actually announced
    if (!changeInfo.url) return;

    // STRICT PROTOCOL FILTER: Only intercept real web pages and local files.
    // This ignores about:newtab, about:blank, about:preferences,
    // chrome:// pages, and our own moz-extension:// tracer.html .
    if (!changeInfo.url.startsWith("http") && !changeInfo.url.startsWith("file")) {
        return;
    }

    // 2. Ignore internal blank pages and our own tracer tab
    if (changeInfo.url === "about:blank" || changeInfo.url.includes("tracer.html")) return;

    // 3. We only care about tabs spawned externally (they have no parent tab)
    if (tab.openerTabId !== undefined) return;

    // 4. Ensure we don't route the same tab twice
    if (routingTabs.has(tabId)) return;

    routingTabs.add(tabId);
    // Clear the memory lock after 5 seconds to prevent memory leaks
    setTimeout(() => routingTabs.delete(tabId), 5000);

    try {
        const targetUrl = changeInfo.url;
        console.log("Intercepted external link:", targetUrl);

        // 1. Generate and Pre-Check the Nonce
        let nonce, title;
        let isUnique = false;

        while (!isUnique) {
            nonce = Math.floor(1000 + Math.random() * 9000).toString();
            title = `Routing: ${nonce}`;

            const check = await browser.runtime.sendNativeMessage(
                "org.hathawaymix.vdnativemsg",
                { action: "check_nonce", title: title }
            );
            isUnique = !check.exists;
        }

        // 2. Swap to the Tracer Tab
        const tracerUrl = browser.runtime.getURL(`tracer.html?id=${nonce}`);
        await browser.tabs.update(tabId, { url: tracerUrl });

        // Give KWin 50ms to read the title from the compositor
        await new Promise(r => setTimeout(r, 50));

        // 3. Locate the Tracer Tab
        const location = await browser.runtime.sendNativeMessage(
            "org.hathawaymix.vdnativemsg",
            { action: "locate_tracer", title: title }
        );

        // 4. Resolve the Route
        if (location.is_local) {
            console.log(`[${nonce}] Tracer found locally. Resuming load.`);
            await browser.tabs.update(tabId, { url: targetUrl });
        } else {
            console.log(`[${nonce}] Tracer on hidden desktop. Rerouting to new window...`);

            // Clean up the stray tab on the hidden desktop
            await browser.tabs.remove(tabId);

            // Spawn the real payload on the current active desktop
            const newWin = await browser.windows.create({ url: targetUrl });

            // Lock the new tab so the extension doesn't try to route it again
            if (newWin.tabs && newWin.tabs.length > 0) {
                const newTabId = newWin.tabs[0].id;
                routingTabs.add(newTabId);
                setTimeout(() => routingTabs.delete(newTabId), 5000);
            }
        }

    } catch (error) {
        console.error("Tracer routing failed:", error);
    }
});
