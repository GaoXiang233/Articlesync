import TurndownService from 'turndown';
import { marked } from 'marked';
import { Readability } from '@mozilla/readability';

const turndownService = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    fence: '```',
    emDelimiter: '_',
    strongDelimiter: '**',
    linkStyle: 'inlined',
    linkReferenceStyle: 'full',
    br: '  \n'
});

turndownService.addRule('strikethrough', {
    filter: ['del', 's', 'strike'],
    replacement: function (content) {
        return '~~' + content + '~~';
    }
});

turndownService.addRule('taskListItems', {
    filter: function (node) {
        return node.type === 'checkbox' &&
            node.parentElement.nodeName === 'LI';
    },
    replacement: function (content, node) {
        return (node.checked ? '[x]' : '[ ]') + ' ';
    }
});

turndownService.addRule('preserveImages', {
    filter: 'img',
    replacement: function (content, node) {
        const alt = node.alt || '';
        const src = node.getAttribute('src') || '';
        const title = node.title || '';
        const titlePart = title ? ' "' + title + '"' : '';
        return src ? '![' + alt + '](' + src + titlePart + ')' : '';
    }
});

turndownService.addRule('table', {
    filter: 'table',
    replacement: function (content, node) {
        const rows = node.querySelectorAll('tr');
        if (rows.length === 0) return '';
        
        let markdownTable = '';
        let headerRowProcessed = false;
        
        rows.forEach((row, index) => {
            const cells = row.querySelectorAll('th, td');
            if (cells.length === 0) return;
            
            const cellContent = Array.from(cells).map(cell => {
                const text = cell.textContent.trim().replace(/\n/g, ' ');
                return text || ' ';
            });
            
            markdownTable += '| ' + cellContent.join(' | ') + ' |\n';
            
            if (!headerRowProcessed && index === 0) {
                const separator = cellContent.map(() => '---');
                markdownTable += '| ' + separator.join(' | ') + ' |\n';
                headerRowProcessed = true;
            }
        });
        
        return '\n' + markdownTable + '\n';
    }
});

marked.setOptions({
    gfm: true,
    breaks: true,
    headerIds: true,
    mangle: false,
    sanitize: false
});

function detectEditorPage() {
    const url = window.location.href;
    const editorPatterns = [
        { pattern: /zhuanlan\.zhihu\.com\/write/i, name: 'zhihu-editor' },
        { pattern: /card\.weibo\.com\/article/i, name: 'weibo-editor' },
        { pattern: /member\.bilibili\.com\/platform\/upload\/text/i, name: 'bilibili-editor' },
        { pattern: /i\.cnblogs\.com\/EditArticles/i, name: 'cnblog-editor' },
        { pattern: /wordpress.*wp-admin\/post-new\.php/i, name: 'wordpress-editor' },
        { pattern: /wp-admin\/post\.php/i, name: 'wordpress-editor' },
        { pattern: /emlog.*admin\/blogger\.php/i, name: 'emlog-editor' },
        { pattern: /discuz.*forum\.php.*mod=post/i, name: 'discuz-editor' },
    ];

    for (const { pattern, name } of editorPatterns) {
        if (pattern.test(url)) {
            return name;
        }
    }

    const hasContentEditable = document.querySelector('[contenteditable="true"]');
    const hasTextarea = document.querySelector('textarea[placeholder*="内容"], textarea[placeholder*="正文"], textarea[placeholder*="文章"]');
    const hasTitleInput = document.querySelector('input[placeholder*="标题"], input[placeholder*="题目"], input[placeholder*="Title"]');

    if (hasContentEditable || hasTextarea || hasTitleInput) {
        return 'generic-editor';
    }

    return null;
}

function extractFromEditor(editorType) {
    console.log(`检测到编辑器页面: ${editorType}`);

    let title = '';
    let content = '';

    const titleSelectors = [
        'input[placeholder*="标题"]',
        'input[placeholder*="题目"]',
        'input[placeholder*="Title"]',
        'input[placeholder*="文章标题"]',
        'textarea[placeholder*="标题"]',
        'h1[contenteditable="true"]',
        '.title-input input',
        '.title-textarea textarea',
        '[class*="title"] input',
        '[class*="Title"] input',
        'input[name*="title"]',
        'input[name*="Title"]',
    ];

    for (const selector of titleSelectors) {
        const el = document.querySelector(selector);
        if (el) {
            if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
                title = el.value || el.textContent;
            } else {
                title = el.textContent || el.innerText;
            }
            if (title && title.trim()) {
                break;
            }
        }
    }

    if (!title) {
        const h1Elements = document.querySelectorAll('h1');
        for (const h1 of h1Elements) {
            const text = h1.textContent.trim();
            if (text && text.length > 0 && text.length < 200) {
                title = text;
                break;
            }
        }
    }

    const contentSelectors = [
        '[contenteditable="true"]',
        'textarea[placeholder*="内容"]',
        'textarea[placeholder*="正文"]',
        'textarea[placeholder*="文章"]',
        'textarea[placeholder*="Content"]',
        '.editor-content [contenteditable="true"]',
        '.article-content [contenteditable="true"]',
        '[class*="editor"] [contenteditable="true"]',
        '[class*="content"] [contenteditable="true"]',
        'textarea[name*="content"]',
        'textarea[name*="Content"]',
        'textarea[name*="body"]',
        'textarea[name*="Body"]',
    ];

    for (const selector of contentSelectors) {
        const elements = document.querySelectorAll(selector);
        for (const el of elements) {
            let elContent = '';
            if (el.tagName === 'TEXTAREA') {
                elContent = el.value;
            } else {
                elContent = el.innerHTML || el.innerText;
            }
            
            if (elContent && elContent.trim().length > 20) {
                content = elContent;
                break;
            }
        }
        if (content) break;
    }

    if (!content) {
        const allTextareas = document.querySelectorAll('textarea');
        for (const textarea of allTextareas) {
            if (textarea.value && textarea.value.trim().length > 50) {
                content = textarea.value;
                break;
            }
        }
    }

    if (!content) {
        const allContentEditable = document.querySelectorAll('[contenteditable="true"]');
        for (const el of allContentEditable) {
            const html = el.innerHTML;
            if (html && html.trim().length > 50) {
                content = html;
                break;
            }
        }
    }

    if (!title) {
        title = document.title || '无标题';
    }

    if (!content) {
        console.warn('无法从编辑器提取内容，使用页面内容');
        const mainContent = document.querySelector('main') || document.querySelector('.main') || document.body;
        content = mainContent.innerHTML;
    }

    return {
        title: title.trim(),
        content: content,
        excerpt: '',
        byline: '',
        dir: 'ltr',
        siteName: '',
        publishedTime: null,
        isEditorPage: true,
        editorType: editorType
    };
}

export function extractArticle() {
    try {
        const editorType = detectEditorPage();
        
        if (editorType) {
            console.log(`检测到编辑器页面，使用编辑器提取逻辑: ${editorType}`);
            return extractFromEditor(editorType);
        }

        const docClone = document.cloneNode(true);
        
        const scripts = docClone.querySelectorAll('script, style, noscript');
        scripts.forEach(el => el.remove());
        
        const reader = new Readability(docClone);
        const article = reader.parse();

        if (article) {
            return {
                title: article.title,
                content: article.content,
                excerpt: article.excerpt,
                byline: article.byline,
                dir: article.dir,
                siteName: article.siteName,
                publishedTime: article.publishedTime
            };
        } else {
            console.warn('Readability 无法提取文章，尝试直接获取页面内容');
            
            const title = document.title || document.querySelector('h1')?.textContent || '无标题';
            const bodyContent = document.body.innerHTML;
            
            return {
                title: title,
                content: bodyContent,
                excerpt: '',
                byline: '',
                dir: 'ltr',
                siteName: '',
                publishedTime: null
            };
        }
    } catch (error) {
        console.error('提取文章失败:', error);
        
        const editorType = detectEditorPage();
        if (editorType) {
            try {
                return extractFromEditor(editorType);
            } catch (e) {
                console.error('从编辑器提取也失败:', e);
            }
        }
        
        const title = document.title || '无标题';
        const bodyContent = document.body.innerHTML;
        
        return {
            title: title,
            content: bodyContent,
            excerpt: '',
            byline: '',
            dir: 'ltr',
            siteName: '',
            publishedTime: null
        };
    }
}

export function htmlToMarkdown(htmlContent) {
    if (!htmlContent || htmlContent.trim() === '') {
        return '';
    }

    try {
        let processedHtml = preprocessHtml(htmlContent);
        const markdown = turndownService.turndown(processedHtml);
        return postprocessMarkdown(markdown);
    } catch (error) {
        console.error('HTML 转 Markdown 失败:', error);
        return htmlToText(htmlContent);
    }
}

function preprocessHtml(html) {
    let processed = html;
    
    processed = processed.replace(/<div[^>]*class="[^"]*highlight[^"]*"[^>]*>/gi, '<pre><code>');
    processed = processed.replace(/<\/div>\s*<\/div>/gi, '</code></pre>');
    
    processed = processed.replace(/<span[^>]*style="[^"]*color:\s*#?[a-fA-F0-9]+[^"]*"[^>]*>/gi, '<span>');
    
    processed = processed.replace(/&nbsp;/g, ' ');
    processed = processed.replace(/&ensp;/g, ' ');
    processed = processed.replace(/&emsp;/g, ' ');
    
    processed = processed.replace(/<br\s*\/?>\s*<br\s*\/?>/gi, '</p><p>');
    
    return processed;
}

function postprocessMarkdown(markdown) {
    let processed = markdown;
    
    processed = processed.replace(/\n{3,}/g, '\n\n');
    
    processed = processed.replace(/^[ \t]+/gm, '');
    
    processed = processed.replace(/\n\n\s*[-*+]\s/g, '\n- ');
    
    processed = processed.replace(/`{3,}(\w*)\s*\n([\s\S]*?)\s*`{3,}/g, '```$1\n$2\n```');
    
    return processed.trim();
}

export function htmlToText(htmlContent) {
    if (!htmlContent || htmlContent.trim() === '') {
        return '';
    }

    try {
        let textContent = htmlContent;
        
        textContent = textContent.replace(/<br\s*\/?>/gi, '\n');
        textContent = textContent.replace(/<\/p>/gi, '\n\n');
        textContent = textContent.replace(/<\/div>/gi, '\n');
        textContent = textContent.replace(/<\/li>/gi, '\n');
        textContent = textContent.replace(/<\/h[1-6]>/gi, '\n\n');
        
        textContent = textContent.replace(/<(h[1-6])[^>]*>/gi, (match, tag) => {
            const level = parseInt(tag.charAt(1));
            return '\n' + '#'.repeat(level) + ' ';
        });
        
        textContent = textContent.replace(/<li[^>]*>/gi, '• ');
        
        textContent = textContent.replace(/&nbsp;/g, ' ');
        textContent = textContent.replace(/&ensp;/g, ' ');
        textContent = textContent.replace(/&emsp;/g, ' ');
        textContent = textContent.replace(/&amp;/g, '&');
        textContent = textContent.replace(/&lt;/g, '<');
        textContent = textContent.replace(/&gt;/g, '>');
        textContent = textContent.replace(/&quot;/g, '"');
        textContent = textContent.replace(/&#39;/g, "'");
        
        textContent = textContent.replace(/<[^>]*>/g, '');
        
        textContent = textContent.replace(/[ \t]+/g, ' ');
        
        textContent = textContent.replace(/\n{3,}/g, '\n\n');
        
        textContent = textContent.replace(/^[ \t]+/gm, '');
        
        return textContent.trim();
    } catch (error) {
        console.error('HTML 转纯文本失败:', error);
        return htmlContent.replace(/<[^>]*>/g, '').trim();
    }
}

export function markdownToHtml(markdownContent) {
    if (!markdownContent || markdownContent.trim() === '') {
        return '';
    }

    try {
        let processedMarkdown = preprocessMarkdown(markdownContent);
        const html = marked.parse(processedMarkdown);
        return postprocessHtml(html);
    } catch (error) {
        console.error('Markdown 转 HTML 失败:', error);
        return `<p>${markdownContent.replace(/\n/g, '<br>')}</p>`;
    }
}

function preprocessMarkdown(markdown) {
    let processed = markdown;
    
    processed = processed.replace(/\r\n/g, '\n');
    processed = processed.replace(/\r/g, '\n');
    
    processed = processed.replace(/^(#+)([^\s#])/gm, '$1 $2');
    
    processed = processed.replace(/^(\s*[-*+])\s*(.*)$/gm, '$1 $2');
    
    processed = processed.replace(/(\n|^)(```)(\w*)(\n)/g, '$1$2$3$4');
    
    return processed;
}

function postprocessHtml(html) {
    let processed = html;
    
    processed = processed.replace(/<p>\s*<\/p>/g, '');
    
    processed = processed.replace(/<code class="language-(\w+)">/gi, '<code class="language-$1">');
    
    processed = processed.replace(/<table>/g, '<table style="border-collapse: collapse; width: 100%;">');
    processed = processed.replace(/<th>/g, '<th style="border: 1px solid #ddd; padding: 8px; background-color: #f5f5f5;">');
    processed = processed.replace(/<td>/g, '<td style="border: 1px solid #ddd; padding: 8px;">');
    
    return processed;
}

export function cleanHtml(htmlContent) {
    if (!htmlContent) return '';

    try {
        let cleaned = htmlContent;
        
        cleaned = cleaned.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '');
        cleaned = cleaned.replace(/<noscript[^>]*>[\s\S]*?<\/noscript>/gi, '');
        cleaned = cleaned.replace(/<iframe[^>]*>[\s\S]*?<\/iframe>/gi, '');
        
        cleaned = cleaned.replace(/\son\w+="[^"]*"/gi, '');
        cleaned = cleaned.replace(/\son\w+='[^']*'/gi, '');
        
        cleaned = cleaned.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
        
        cleaned = cleaned.replace(/\s*style="[^"]*display\s*:\s*none[^"]*"[^>]*>/gi, '');
        
        cleaned = cleaned.replace(/\s+class="[^"]*"/gi, '');
        cleaned = cleaned.replace(/\s+id="[^"]*"/gi, '');
        
        cleaned = cleaned.replace(/\s{2,}/g, ' ');
        cleaned = cleaned.replace(/>\s+</g, '><');
        
        return cleaned.trim();
    } catch (error) {
        console.error('清理 HTML 失败:', error);
        return htmlContent;
    }
}

export function extractImages(htmlContent) {
    if (!htmlContent) return [];

    try {
        const images = [];
        const imgRegex = /<img[^>]+src\s*=\s*["']([^"']+)["'][^>]*>/gi;
        const altRegex = /alt\s*=\s*["']([^"']+)["']/i;
        const titleRegex = /title\s*=\s*["']([^"']+)["']/i;
        
        let match;
        while ((match = imgRegex.exec(htmlContent)) !== null) {
            const src = match[1];
            const altMatch = altRegex.exec(match[0]);
            const titleMatch = titleRegex.exec(match[0]);
            
            images.push({
                src: src,
                alt: altMatch ? altMatch[1] : '',
                title: titleMatch ? titleMatch[1] : '',
                rawHtml: match[0]
            });
        }
        
        return images;
    } catch (error) {
        console.error('提取图片失败:', error);
        return [];
    }
}

export function extractLinks(htmlContent) {
    if (!htmlContent) return [];

    try {
        const links = [];
        const linkRegex = /<a[^>]+href\s*=\s*["']([^"']+)["'][^>]*>([^<]*)<\/a>/gi;
        
        let match;
        while ((match = linkRegex.exec(htmlContent)) !== null) {
            links.push({
                href: match[1],
                text: match[2].trim(),
                rawHtml: match[0]
            });
        }
        
        return links;
    } catch (error) {
        console.error('提取链接失败:', error);
        return [];
    }
}

export function sanitizeHtml(htmlContent) {
    if (!htmlContent) return '';

    const allowedTags = [
        'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
        'p', 'br', 'hr',
        'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del',
        'a', 'img',
        'ul', 'ol', 'li',
        'blockquote', 'pre', 'code',
        'table', 'thead', 'tbody', 'tr', 'th', 'td',
        'div', 'span'
    ];

    const allowedAttributes = {
        'a': ['href', 'title', 'target'],
        'img': ['src', 'alt', 'title', 'width', 'height'],
        'table': ['border', 'cellpadding', 'cellspacing'],
        'th': ['colspan', 'rowspan', 'align'],
        'td': ['colspan', 'rowspan', 'align'],
        'code': ['class']
    };

    try {
        let cleaned = htmlContent;
        
        cleaned = cleaned.replace(/<\s*script[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '');
        cleaned = cleaned.replace(/<\s*iframe[^>]*>[\s\S]*?<\s*\/\s*iframe\s*>/gi, '');
        cleaned = cleaned.replace(/<\s*noscript[^>]*>[\s\S]*?<\s*\/\s*noscript\s*>/gi, '');
        
        cleaned = cleaned.replace(/\s+on\w+="[^"]*"/gi, '');
        cleaned = cleaned.replace(/\s+on\w+='[^']*'/gi, '');
        cleaned = cleaned.replace(/\s+on\w+=\w+/gi, '');
        
        cleaned = cleaned.replace(/\s+javascript\s*:/gi, '');
        cleaned = cleaned.replace(/\s+vbscript\s*:/gi, '');
        cleaned = cleaned.replace(/\s+data\s*:/gi, '');
        
        cleaned = cleaned.replace(/<\s*(\w+)/gi, (match, tag) => {
            const lowerTag = tag.toLowerCase();
            if (!allowedTags.includes(lowerTag)) {
                return '<!--';
            }
            return match;
        });
        
        cleaned = cleaned.replace(/<\s*\/\s*(\w+)/gi, (match, tag) => {
            const lowerTag = tag.toLowerCase();
            if (!allowedTags.includes(lowerTag)) {
                return '-->';
            }
            return match;
        });
        
        return cleaned;
    } catch (error) {
        console.error('HTML 安全过滤失败:', error);
        return htmlContent;
    }
}

export {
    turndownService,
    marked
};
