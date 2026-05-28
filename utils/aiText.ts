type AiEndpoint = {
  name: string;
  request: () => Promise<string>;
};

type ChatCompletionResponse = {
  choices?: Array<{
    message?: { content?: string };
    text?: string;
  }>;
  error?: { message?: string } | string;
};

const CHAT_ENDPOINTS = [
  'https://text.pollinations.ai/openai',
  'https://gen.pollinations.ai/v1/chat/completions',
];

const SIMPLE_TEXT_ENDPOINTS = [
  'https://text.pollinations.ai',
  'https://gen.pollinations.ai/text',
];

const getOptionalAiKey = () => {
  const env = (globalThis as any)?.process?.env;
  return env?.EXPO_PUBLIC_POLLINATIONS_API_KEY || env?.EXPO_PUBLIC_AI_API_KEY;
};

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const cleanAiText = (value: string) => {
  const text = value.trim();
  if (!text) throw new Error('AI returned an empty response');
  if (text.startsWith('<!DOCTYPE') || text.startsWith('<html')) {
    throw new Error('AI service returned an HTML error page');
  }
  return text;
};

const parseChatCompletion = (data: ChatCompletionResponse) => {
  if (data.error) {
    const message = typeof data.error === 'string' ? data.error : data.error.message;
    throw new Error(message || 'AI service rejected the request');
  }

  const text = data.choices?.[0]?.message?.content || data.choices?.[0]?.text || '';
  return cleanAiText(text);
};

const fetchWithTimeout = async (url: string, init: RequestInit, timeoutMs: number) => {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeout = setTimeout(() => controller?.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: controller?.signal,
    });
  } catch (error: any) {
    if (error?.name === 'AbortError') {
      throw new Error('AI request timed out');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
};

const createChatRequest = (url: string, prompt: string, timeoutMs: number): AiEndpoint => ({
  name: url,
  request: async () => {
    const aiKey = getOptionalAiKey();
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };

    if (aiKey) {
      headers.Authorization = `Bearer ${aiKey}`;
    }

    const response = await fetchWithTimeout(
      url,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: 'openai',
          stream: false,
          temperature: 0.7,
          max_tokens: 420,
          messages: [
            {
              role: 'system',
              content: 'Write clear, helpful text for a community volunteering mobile app. Keep it practical, warm, and concise.',
            },
            { role: 'user', content: prompt },
          ],
        }),
      },
      timeoutMs
    );

    if (!response.ok) {
      throw new Error(`AI service unavailable (${response.status})`);
    }

    const text = await response.text();
    try {
      return parseChatCompletion(JSON.parse(text));
    } catch (error) {
      return cleanAiText(text);
    }
  },
});

const createSimpleTextRequest = (baseUrl: string, prompt: string, timeoutMs: number): AiEndpoint => ({
  name: baseUrl,
  request: async () => {
    const encodedPrompt = encodeURIComponent(prompt.slice(0, 1800));
    const aiKey = getOptionalAiKey();
    const keyQuery = aiKey ? `?key=${encodeURIComponent(aiKey)}` : '';
    const response = await fetchWithTimeout(
      `${baseUrl}/${encodedPrompt}${keyQuery}`,
      { method: 'GET', headers: { Accept: 'text/plain' } },
      timeoutMs
    );

    if (!response.ok) {
      throw new Error(`AI text service unavailable (${response.status})`);
    }

    return cleanAiText(await response.text());
  },
});

export const fetchAiText = async (prompt: string, timeoutMs = 15000) => {
  const endpoints: AiEndpoint[] = [
    ...CHAT_ENDPOINTS.map(endpoint => createChatRequest(endpoint, prompt, timeoutMs)),
    ...SIMPLE_TEXT_ENDPOINTS.map(endpoint => createSimpleTextRequest(endpoint, prompt, timeoutMs)),
  ];

  let lastError: unknown;
  for (let round = 0; round < 2; round += 1) {
    for (const endpoint of endpoints) {
      try {
        return await endpoint.request();
      } catch (error) {
        lastError = error;
        console.warn(`AI endpoint failed: ${endpoint.name}`, error);
      }
    }
    await sleep(500 + round * 750);
  }

  throw lastError instanceof Error ? lastError : new Error('AI service is unavailable');
};
