// Keep track of new tabs that might be external links
const candidateTabs = new Set();
// Keep track of tabs actively being routed to prevent loops
const routingTabs = new Set();

const vdnativemsgName = "org.hathawaymix.vdnativemsg";

browser.tabs.onCreated.addListener((tab) => {
    // If it has a parent tab, it was spawned from inside the browser. Ignore.
    if (tab.openerTabId !== undefined) return;

    // Tag this brand-new tab as a candidate for external routing
    candidateTabs.add(tab.id);

    // If no URL is injected within 2 seconds, it's just a normal manual Ctrl+T tab.
    // Expire the tag so normal browsing isn't hijacked.
    setTimeout(() => candidateTabs.delete(tab.id), 2000);
});

browser.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
    if (!changeInfo.url) return;

    // STRICT PROTOCOL FILTER: Only intercept real web pages and local files.
    if (!changeInfo.url.startsWith("http") && !changeInfo.url.startsWith("file")) {
        return;
    }

    // THE CRITICAL CHECK: Was this tab *just* created externally?
    if (!candidateTabs.has(tabId)) return;

    // Consume the candidate tag so subsequent navigation in this tab is ignored
    candidateTabs.delete(tabId);

    // Ensure we don't route the same tab twice
    if (routingTabs.has(tabId)) return;

    routingTabs.add(tabId);
    setTimeout(() => routingTabs.delete(tabId), 5000);

    try {
        const targetUrl = changeInfo.url;
        console.log("Intercepted external link:", targetUrl);

        // 1. Generate and Pre-Check the Nonce
        let nonce = Math.floor(1000 + Math.random() * 9000).toString();
        let title = `Routing: ${nonce}`;
        let isUnique = false;

        while (!isUnique) {
            const check = await browser.runtime.sendNativeMessage(
                vdnativemsgName,
                { action: "check_nonce", title: title }
            );
            if (!check.exists) {
                isUnique = true;
            } else {
                nonce = Math.floor(1000 + Math.random() * 9000).toString();
                title = `Routing: ${nonce}`;
            }
        }

        // 2. Swap to the Tracer Tab
        const tracerUrl = browser.runtime.getURL(`tracer.html?id=${nonce}`);
        await browser.tabs.update(tabId, { url: tracerUrl });

        // Give KWin 50ms to read the title from the compositor
        await new Promise(r => setTimeout(r, 50));

        // 3. Locate the Tracer Tab
        const location = await browser.runtime.sendNativeMessage(
            vdnativemsgName,
            { action: "locate_tracer", title: title }
        );

        // 4. Resolve the Route
        if (location.is_local) {
            console.log(`[${nonce}] Tracer found locally. Resuming load.`);
            await browser.tabs.update(tabId, { url: targetUrl });
        } else {
            console.log(`[${nonce}] Tracer on hidden desktop. Rerouting to new window...`);

            await browser.tabs.remove(tabId);
            const newWin = await browser.windows.create({ url: targetUrl });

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
