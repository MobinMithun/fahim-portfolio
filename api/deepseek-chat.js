const DEEPSEEK_API_URL = 'https://api.deepseek.com/chat/completions';
const { isAuthenticated } = require('./_lib/session');
const MAX_MESSAGES = 32;
const MAX_MESSAGE_LENGTH = 60000;
const MAX_TOTAL_LENGTH = 90000;
const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'create_task',
      description: 'Add a task to the active project. If there are multiple milestones, specify the best matching milestone.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          milestone: { type: 'string', description: 'Existing milestone name; required when the project has more than one milestone.' },
          status: { type: 'string', enum: ['To do', 'In progress', 'Done'] },
          startDate: { type: 'string', description: 'Optional date in YYYY-MM-DD format.' },
          deadline: { type: 'string', description: 'Optional date in YYYY-MM-DD format.' },
          assignedTo: { type: 'string' },
          notes: { type: 'string' },
        },
        required: ['title'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_task',
      description: 'Update an existing active-project task, including moving it to another milestone. Identify it by its exact current title and, when needed, current milestone.',
      parameters: {
        type: 'object',
        properties: {
          taskTitle: { type: 'string' },
          currentMilestone: { type: 'string' },
          milestone: { type: 'string', description: 'New milestone to move this task into.' },
          title: { type: 'string' },
          status: { type: 'string', enum: ['To do', 'In progress', 'Done'] },
          startDate: { type: 'string', description: 'Date in YYYY-MM-DD format; empty string clears it.' },
          deadline: { type: 'string', description: 'Date in YYYY-MM-DD format; empty string clears it.' },
          assignedTo: { type: 'string' },
          notes: { type: 'string' },
        },
        required: ['taskTitle'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_milestone',
      description: 'Add a milestone to the active project.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          notes: { type: 'string' },
        },
        required: ['name'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_milestone',
      description: 'Rename or edit the notes of an existing milestone in the active project.',
      parameters: {
        type: 'object',
        properties: {
          milestoneName: { type: 'string' },
          name: { type: 'string' },
          notes: { type: 'string' },
        },
        required: ['milestoneName'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_project_objective',
      description: 'Write or revise the objective/description for the active project.',
      parameters: {
        type: 'object',
        properties: {
          objective: { type: 'string' },
        },
        required: ['objective'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_deliverable',
      description: 'Add a deliverable to the active project.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          link: { type: 'string' },
          complete: { type: 'boolean' },
        },
        required: ['name'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_deliverable',
      description: 'Update the name, link, or completion state of an existing deliverable.',
      parameters: {
        type: 'object',
        properties: {
          deliverableName: { type: 'string' },
          name: { type: 'string' },
          link: { type: 'string' },
          complete: { type: 'boolean' },
        },
        required: ['deliverableName'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delete_deliverable',
      description: 'Delete an existing deliverable. The user must confirm before this action is performed.',
      parameters: {
        type: 'object',
        properties: {
          deliverableName: { type: 'string' },
        },
        required: ['deliverableName'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delete_task',
      description: 'Delete a task from the active project. The user must confirm before this action is performed.',
      parameters: {
        type: 'object',
        properties: {
          taskTitle: { type: 'string' },
          milestone: { type: 'string' },
        },
        required: ['taskTitle'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'delete_milestone',
      description: 'Delete a milestone and its tasks from the active project. The user must confirm before this action is performed.',
      parameters: {
        type: 'object',
        properties: {
          milestoneName: { type: 'string' },
        },
        required: ['milestoneName'],
        additionalProperties: false,
      },
    },
  },
];

module.exports = async function handler(req, res) {
  if (!isAuthenticated(req)) {
    res.status(401).json({ error: 'Sign in to use the task assistant.' });
    return;
  }

  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ configured: typeof apiKey === 'string' && apiKey.trim().length > 0 });
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  if (typeof apiKey !== 'string' || !apiKey.trim()) {
    res.status(503).json({ error: 'DeepSeek is not configured. Set DEEPSEEK_API_KEY in the server environment.' });
    return;
  }

  const { messages } = req.body || {};
  if (!Array.isArray(messages) || messages.length < 2 || messages.length > MAX_MESSAGES) {
    res.status(400).json({ error: 'The chat conversation is invalid.' });
    return;
  }

  let totalLength = 0;
  for (const message of messages) {
    if (
      !message ||
      !['system', 'user', 'assistant', 'tool'].includes(message.role) ||
      (typeof message.content !== 'string' && message.content !== null) ||
      (typeof message.content === 'string' && message.content.length > MAX_MESSAGE_LENGTH)
    ) {
      res.status(400).json({ error: 'A chat message is invalid or too long.' });
      return;
    }

    if (typeof message.content === 'string') totalLength += message.content.length;
    if (message.role === 'assistant' && message.tool_calls !== undefined) {
      if (!Array.isArray(message.tool_calls) || message.tool_calls.length > 6) {
        res.status(400).json({ error: 'The assistant tool calls are invalid.' });
        return;
      }
      for (const call of message.tool_calls) {
        if (
          !call ||
          typeof call.id !== 'string' ||
          call.type !== 'function' ||
          !TOOLS.some(tool => tool.function.name === call.function?.name) ||
          typeof call.function?.arguments !== 'string' ||
          call.function.arguments.length > 4000
        ) {
          res.status(400).json({ error: 'An assistant tool call is invalid.' });
          return;
        }
        totalLength += call.function.arguments.length;
      }
    }
    if (message.role === 'tool' && (typeof message.tool_call_id !== 'string' || !message.tool_call_id)) {
      res.status(400).json({ error: 'A tool response is invalid.' });
      return;
    }
  }

  if (totalLength > MAX_TOTAL_LENGTH) {
    res.status(400).json({ error: 'The chat context is too long. Start a new conversation.' });
    return;
  }

  try {
    const response = await fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages,
        tools: TOOLS,
        tool_choice: 'auto',
        stream: false,
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!response.ok) {
      const status = response.status === 401 || response.status === 403
        ? response.status
        : response.status === 429
          ? 429
          : 502;
      const error = status === 401 || status === 403
        ? 'DeepSeek rejected the configured API key. Check DEEPSEEK_API_KEY.'
        : status === 429
          ? 'DeepSeek rate limit reached. Please wait and try again.'
          : `DeepSeek request failed (HTTP ${response.status}).`;
      res.status(status).json({ error });
      return;
    }

    const result = await response.json();
    const message = result.choices?.[0]?.message;
    if (
      !message ||
      (typeof message.content !== 'string' && message.content !== null) ||
      (message.tool_calls !== undefined && !Array.isArray(message.tool_calls))
    ) {
      res.status(502).json({ error: 'DeepSeek returned an invalid response.' });
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ message });
  } catch (error) {
    console.error('DeepSeek API request failed:', error.message);
    res.status(502).json({
      error: error.name === 'TimeoutError'
        ? 'DeepSeek took too long to respond. Please try again.'
        : 'Unable to reach DeepSeek. Check your connection and try again.',
    });
  }
};
