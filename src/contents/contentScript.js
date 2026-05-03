import { extractArticle } from './extractArticle';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === "startExtraction") {
        const articleData = extractArticle();
        chrome.runtime.sendMessage({
            action: 'articleExtracted',
            data: articleData
        });
        sendResponse({ success: true });
        return true;
    } else if (message.action === "checkScript") {
        sendResponse({ 
            status: "scriptAlreadyInjected",
            scriptInjected: true 
        });
        return true;
    } else if (message.action === "showError") {
        console.error('Content script received error:', message.error);
        sendResponse({ success: true });
        return true;
    }
});