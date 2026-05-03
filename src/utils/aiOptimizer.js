const AI_OPTIMIZATION_TYPES = {
    TITLE_ENHANCE: 'title_enhance',
    CONTENT_POLISH: 'content_polish',
    SEO_OPTIMIZE: 'seo_optimize',
    SUMMARIZE: 'summarize',
    GRAMMAR_CHECK: 'grammar_check'
};

const AI_PROVIDERS = {
    OPENAI: 'openai',
    LOCAL: 'local',
    CUSTOM: 'custom'
};

class AIOptimizer {
    constructor() {
        this.provider = AI_PROVIDERS.LOCAL;
        this.apiKey = null;
        this.apiEndpoint = null;
        this.model = 'gpt-3.5-turbo';
        this.enabled = false;
        this.loadSettings();
    }

    async loadSettings() {
        try {
            const result = await chrome.storage.local.get(['aiSettings']);
            const settings = result.aiSettings || {};
            
            this.provider = settings.provider || AI_PROVIDERS.LOCAL;
            this.apiKey = settings.apiKey || null;
            this.apiEndpoint = settings.apiEndpoint || null;
            this.model = settings.model || 'gpt-3.5-turbo';
            this.enabled = settings.enabled || false;
            
        } catch (error) {
            console.warn('加载 AI 设置失败:', error);
        }
    }

    async saveSettings(settings) {
        try {
            this.provider = settings.provider || this.provider;
            this.apiKey = settings.apiKey || this.apiKey;
            this.apiEndpoint = settings.apiEndpoint || this.apiEndpoint;
            this.model = settings.model || this.model;
            this.enabled = settings.enabled !== undefined ? settings.enabled : this.enabled;
            
            await chrome.storage.local.set({
                aiSettings: {
                    provider: this.provider,
                    apiKey: this.apiKey,
                    apiEndpoint: this.apiEndpoint,
                    model: this.model,
                    enabled: this.enabled
                }
            });
            
            return true;
        } catch (error) {
            console.error('保存 AI 设置失败:', error);
            return false;
        }
    }

    isEnabled() {
        return this.enabled;
    }

    async optimizeTitle(title, options = {}) {
        const {
            tone = 'professional',
            maxLength = 30,
            keywords = []
        } = options;

        if (!title || title.trim().length === 0) {
            return {
                success: false,
                error: '标题不能为空',
                original: title
            };
        }

        if (!this.enabled || this.provider === AI_PROVIDERS.LOCAL) {
            return this._localTitleEnhance(title, { tone, maxLength, keywords });
        }

        try {
            const prompt = this._buildTitlePrompt(title, { tone, maxLength, keywords });
            const response = await this._callAI(prompt);
            
            return {
                success: true,
                original: title,
                optimized: response,
                type: AI_OPTIMIZATION_TYPES.TITLE_ENHANCE
            };
        } catch (error) {
            console.warn('AI 标题优化失败，使用本地优化:', error);
            return this._localTitleEnhance(title, { tone, maxLength, keywords });
        }
    }

    async optimizeContent(content, options = {}) {
        const {
            tone = 'professional',
            includeSummary = false,
            optimizeSEO = false,
            checkGrammar = false
        } = options;

        if (!content || content.trim().length === 0) {
            return {
                success: false,
                error: '内容不能为空',
                original: content
            };
        }

        if (!this.enabled || this.provider === AI_PROVIDERS.LOCAL) {
            return this._localContentPolish(content, { tone, includeSummary, optimizeSEO, checkGrammar });
        }

        try {
            const prompt = this._buildContentPrompt(content, options);
            const response = await this._callAI(prompt);
            
            const result = {
                success: true,
                original: content,
                optimized: response,
                type: AI_OPTIMIZATION_TYPES.CONTENT_POLISH
            };

            if (includeSummary) {
                result.summary = await this.summarize(content);
            }

            return result;
        } catch (error) {
            console.warn('AI 内容优化失败，使用本地优化:', error);
            return this._localContentPolish(content, options);
        }
    }

    async summarize(content, maxSentences = 5) {
        if (!content || content.trim().length === 0) {
            return {
                success: false,
                error: '内容不能为空'
            };
        }

        if (!this.enabled || this.provider === AI_PROVIDERS.LOCAL) {
            return this._localSummarize(content, maxSentences);
        }

        try {
            const prompt = `请将以下内容总结为 ${maxSentences} 句话：\n\n${content}\n\n总结：`;
            const response = await this._callAI(prompt);
            
            return {
                success: true,
                summary: response,
                originalLength: content.length,
                type: AI_OPTIMIZATION_TYPES.SUMMARIZE
            };
        } catch (error) {
            console.warn('AI 摘要生成失败，使用本地摘要:', error);
            return this._localSummarize(content, maxSentences);
        }
    }

    async checkGrammar(content) {
        if (!content || content.trim().length === 0) {
            return {
                success: false,
                error: '内容不能为空'
            };
        }

        if (!this.enabled || this.provider === AI_PROVIDERS.LOCAL) {
            return this._localGrammarCheck(content);
        }

        try {
            const prompt = `请检查以下内容的语法和拼写错误，并给出修正建议：\n\n${content}\n\n请按以下格式返回：
            - 原始内容：[问题句子]
            - 错误类型：[语法/拼写/标点]
            - 修正建议：[正确的句子]`;
            
            const response = await this._callAI(prompt);
            
            return {
                success: true,
                original: content,
                corrections: response,
                type: AI_OPTIMIZATION_TYPES.GRAMMAR_CHECK
            };
        } catch (error) {
            console.warn('AI 语法检查失败，使用本地检查:', error);
            return this._localGrammarCheck(content);
        }
    }

    async optimizeSEO(content, options = {}) {
        const {
            targetKeywords = [],
            maxKeywordDensity = 0.03,
            includeMetaDescription = true
        } = options;

        if (!content || content.trim().length === 0) {
            return {
                success: false,
                error: '内容不能为空'
            };
        }

        if (!this.enabled || this.provider === AI_PROVIDERS.LOCAL) {
            return this._localSEOOptimize(content, options);
        }

        try {
            let prompt = `请对以下内容进行 SEO 优化：\n\n${content}\n\n`;
            
            if (targetKeywords.length > 0) {
                prompt += `目标关键词：${targetKeywords.join(', ')}\n`;
            }
            
            prompt += `关键词密度建议：不超过 ${maxKeywordDensity * 100}%\n`;
            
            if (includeMetaDescription) {
                prompt += `请同时生成一个 150-160 字符的 meta 描述。\n`;
            }
            
            const response = await this._callAI(prompt);
            
            return {
                success: true,
                original: content,
                optimized: response,
                targetKeywords: targetKeywords,
                type: AI_OPTIMIZATION_TYPES.SEO_OPTIMIZE
            };
        } catch (error) {
            console.warn('AI SEO 优化失败，使用本地优化:', error);
            return this._localSEOOptimize(content, options);
        }
    }

    _localTitleEnhance(title, options) {
        const { maxLength, keywords } = options;
        
        let enhanced = title.trim();
        
        const patterns = [
            { pattern: /^[【「『(]/, replacement: '' },
            { pattern: /[】」』)]$/, replacement: '' },
            { pattern: /\s+/g, replacement: ' ' },
        ];
        
        patterns.forEach(({ pattern, replacement }) => {
            enhanced = enhanced.replace(pattern, replacement);
        });
        
        if (maxLength && enhanced.length > maxLength) {
            enhanced = enhanced.substring(0, maxLength - 3) + '...';
        }
        
        if (keywords && keywords.length > 0) {
            const hasKeywords = keywords.some(kw => enhanced.includes(kw));
            if (!hasKeywords) {
                enhanced = `${keywords[0]}：${enhanced}`;
            }
        }
        
        return {
            success: true,
            original: title,
            optimized: enhanced,
            isLocal: true,
            type: AI_OPTIMIZATION_TYPES.TITLE_ENHANCE,
            suggestions: [
                '建议标题控制在 15-25 字之间',
                '建议在标题中包含核心关键词',
                '建议使用数字、疑问词等吸引点击'
            ]
        };
    }

    _localContentPolish(content, options) {
        let polished = content;
        
        polished = polished.replace(/([。！？])\s*/g, '$1\n');
        polished = polished.replace(/([，；])\s*/g, '$1');
        polished = polished.replace(/\n{3,}/g, '\n\n');
        polished = polished.trim();
        
        const result = {
            success: true,
            original: content,
            optimized: polished,
            isLocal: true,
            type: AI_OPTIMIZATION_TYPES.CONTENT_POLISH,
            stats: {
                originalLength: content.length,
                polishedLength: polished.length,
                paragraphCount: (polished.match(/\n\n/g) || []).length + 1
            }
        };

        if (options.includeSummary) {
            result.summary = this._localSummarize(content);
        }

        if (options.checkGrammar) {
            result.grammarCheck = this._localGrammarCheck(content);
        }

        return result;
    }

    _localSummarize(content, maxSentences = 5) {
        const sentences = content.split(/[。！？.!?]+/).filter(s => s.trim().length > 0);
        
        let summary = '';
        const sentenceCount = Math.min(sentences.length, maxSentences);
        
        if (sentences.length <= maxSentences) {
            summary = sentences.join('。');
        } else {
            const keyPositions = [0, Math.floor(sentences.length / 2), sentences.length - 1];
            const selectedSentences = [];
            
            for (let i = 0; i < sentenceCount && i < sentences.length; i++) {
                if (keyPositions.includes(i) || i < maxSentences) {
                    selectedSentences.push(sentences[i]);
                }
            }
            
            summary = selectedSentences.join('。');
        }
        
        return {
            success: true,
            summary: summary + (summary.endsWith('。') ? '' : '。'),
            originalLength: content.length,
            summaryLength: summary.length,
            isLocal: true,
            type: AI_OPTIMIZATION_TYPES.SUMMARIZE
        };
    }

    _localGrammarCheck(content) {
        const issues = [];
        
        const commonErrors = [
            { pattern: /的地得/g, message: '请注意"的、地、得"的正确用法', type: '语法' },
            { pattern: /在再/g, message: '请注意"在、再"的正确用法', type: '语法' },
            { pattern: /那哪/g, message: '请注意"那、哪"的正确用法', type: '语法' },
            { pattern: /[，。！？；：][，。！？；：]+/g, message: '连续的标点符号', type: '标点' },
            { pattern: /\s+[，。！？]/g, message: '标点符号前不应有空格', type: '格式' },
        ];
        
        commonErrors.forEach(({ pattern, message, type }) => {
            const matches = content.match(pattern);
            if (matches) {
                issues.push({
                    type: type,
                    message: message,
                    matches: matches.slice(0, 5)
                });
            }
        });
        
        const sentences = content.split(/[。！？.!?]+/);
        const longSentences = sentences.filter(s => s.length > 100);
        
        if (longSentences.length > 0) {
            issues.push({
                type: '建议',
                message: `发现 ${longSentences.length} 个长句（超过 100 字），建议拆分`,
                count: longSentences.length
            });
        }
        
        return {
            success: true,
            original: content,
            issues: issues,
            isLocal: true,
            type: AI_OPTIMIZATION_TYPES.GRAMMAR_CHECK,
            suggestions: [
                '建议每句不超过 50 字',
                '建议使用多样化的句式',
                '建议检查"的、地、得"的正确用法'
            ]
        };
    }

    _localSEOOptimize(content, options) {
        const { targetKeywords } = options;
        
        let keywordAnalysis = {};
        
        if (targetKeywords && targetKeywords.length > 0) {
            targetKeywords.forEach(kw => {
                const regex = new RegExp(kw, 'g');
                const matches = content.match(regex);
                keywordAnalysis[kw] = {
                    count: matches ? matches.length : 0,
                    density: matches ? (matches.length * kw.length / content.length).toFixed(4) : 0
                };
            });
        }
        
        const paragraphs = content.split('\n\n');
        const hasIntro = paragraphs[0] && paragraphs[0].length < 200;
        const hasConclusion = paragraphs.length > 1 && paragraphs[paragraphs.length - 1].length < 200;
        
        return {
            success: true,
            original: content,
            isLocal: true,
            type: AI_OPTIMIZATION_TYPES.SEO_OPTIMIZE,
            analysis: {
                keywordAnalysis: keywordAnalysis,
                wordCount: content.replace(/\s/g, '').length,
                paragraphCount: paragraphs.length,
                hasIntro: hasIntro,
                hasConclusion: hasConclusion
            },
            suggestions: [
                '建议在首段和末段包含核心关键词',
                '建议文章字数在 500-2000 字之间',
                '建议使用 H2、H3 等标题标签组织内容',
                '建议关键词密度控制在 2%-3% 之间'
            ],
            metaDescription: this._generateMetaDescription(content)
        };
    }

    _generateMetaDescription(content) {
        const cleanContent = content.replace(/[#*\[\]\n]/g, ' ').replace(/\s+/g, ' ').trim();
        const maxLength = 160;
        
        if (cleanContent.length <= maxLength) {
            return cleanContent;
        }
        
        const periodIndex = cleanContent.lastIndexOf('。', maxLength);
        if (periodIndex > 50) {
            return cleanContent.substring(0, periodIndex + 1);
        }
        
        const spaceIndex = cleanContent.lastIndexOf(' ', maxLength);
        if (spaceIndex > 50) {
            return cleanContent.substring(0, spaceIndex) + '...';
        }
        
        return cleanContent.substring(0, maxLength - 3) + '...';
    }

    _buildTitlePrompt(title, options) {
        const { tone, maxLength, keywords } = options;
        
        let prompt = `请优化以下文章标题，要求：\n`;
        prompt += `1. 吸引读者点击\n`;
        prompt += `2. 语气：${this._getToneDescription(tone)}\n`;
        
        if (maxLength) {
            prompt += `3. 字数控制在 ${maxLength} 字以内\n`;
        }
        
        if (keywords && keywords.length > 0) {
            prompt += `4. 请包含以下关键词：${keywords.join('、')}\n`;
        }
        
        prompt += `\n原始标题：${title}\n\n优化后的标题：`;
        
        return prompt;
    }

    _buildContentPrompt(content, options) {
        const { tone, optimizeSEO, checkGrammar } = options;
        
        let prompt = `请优化以下文章内容：\n\n${content}\n\n`;
        prompt += `优化要求：\n`;
        prompt += `1. 使表达更流畅自然\n`;
        prompt += `2. 保持原意不变\n`;
        prompt += `3. 语气：${this._getToneDescription(tone)}\n`;
        
        if (optimizeSEO) {
            prompt += `4. 进行 SEO 优化\n`;
        }
        
        if (checkGrammar) {
            prompt += `5. 检查并修正语法错误\n`;
        }
        
        prompt += `\n优化后的内容：`;
        
        return prompt;
    }

    _getToneDescription(tone) {
        const toneMap = {
            'professional': '专业、正式',
            'friendly': '亲切、友好',
            'casual': '轻松、随意',
            'academic': '学术、严谨',
            'exciting': '热情、激动'
        };
        return toneMap[tone] || '专业、正式';
    }

    async _callAI(prompt) {
        if (!this.apiKey && this.provider !== AI_PROVIDERS.LOCAL) {
            throw new Error('API Key 未配置');
        }

        let endpoint = this.apiEndpoint;
        let headers = {
            'Content-Type': 'application/json'
        };

        if (this.provider === AI_PROVIDERS.OPENAI) {
            endpoint = endpoint || 'https://api.openai.com/v1/chat/completions';
            headers['Authorization'] = `Bearer ${this.apiKey}`;
        }

        const requestBody = {
            model: this.model,
            messages: [
                {
                    role: 'user',
                    content: prompt
                }
            ],
            temperature: 0.7,
            max_tokens: 2000
        };

        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: headers,
                body: JSON.stringify(requestBody)
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`API 请求失败: ${response.status} - ${errorText}`);
            }

            const data = await response.json();
            
            if (data.choices && data.choices[0] && data.choices[0].message) {
                return data.choices[0].message.content.trim();
            }
            
            throw new Error('API 响应格式错误');
            
        } catch (error) {
            console.error('AI API 调用失败:', error);
            throw error;
        }
    }

    getOptimizationTypes() {
        return AI_OPTIMIZATION_TYPES;
    }

    getProviders() {
        return AI_PROVIDERS;
    }

    async testConnection() {
        if (!this.enabled || this.provider === AI_PROVIDERS.LOCAL) {
            return {
                success: true,
                message: '本地模式已启用'
            };
        }

        try {
            const response = await this._callAI('你好，请回复"测试成功"');
            return {
                success: true,
                message: '连接测试成功',
                response: response
            };
        } catch (error) {
            return {
                success: false,
                message: '连接测试失败',
                error: error.message
            };
        }
    }
}

export default new AIOptimizer();
