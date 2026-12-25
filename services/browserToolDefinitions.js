import { Type } from '@google/genai';

/**
 * Gemini Live / FunctionDeclaration tool definitions for the Playwright browser module.
 * Drop directly into `tools: [{ functionDeclarations: [...existing, ...browserToolDeclarations] }]`.
 */
export const browserToolDeclarations = [
  {
    name: 'browser_navigate',
    description:
      'Opens or navigates the integrated Playwright Chromium browser to a public http/https URL, optionally switching between desktop and mobile viewports.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: {
          type: Type.STRING,
          description: 'Public http:// or https:// URL to open.'
        },
        viewport: {
          type: Type.STRING,
          enum: ['desktop', 'mobile'],
          description: 'Viewport profile: "desktop" (1440x900) or "mobile" (390x844 touch).'
        }
      },
      required: ['url']
    }
  },
  {
    name: 'browser_click',
    description: 'Clicks an element on the active Playwright page using a CSS or Playwright text selector (e.g. "button[type=submit]" or "text=Sign in").',
    parameters: {
      type: Type.OBJECT,
      properties: {
        selector: {
          type: Type.STRING,
          description: 'CSS selector or Playwright selector string.'
        }
      },
      required: ['selector']
    }
  },
  {
    name: 'browser_type',
    description: 'Types text into an input or textarea matching a selector on the active Playwright page (optionally pressing Enter). Password and card fields are blocked.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        selector: {
          type: Type.STRING,
          description: 'CSS or Playwright selector targeting the input/textarea.'
        },
        text: {
          type: Type.STRING,
          description: 'Text to type into the field.'
        },
        pressEnter: {
          type: Type.BOOLEAN,
          description: 'Set true to press Enter after typing (e.g. to submit a search box).'
        }
      },
      required: ['selector', 'text']
    }
  },
  {
    name: 'browser_scroll',
    description: 'Scrolls the active Playwright page up, down, to the top, or to the bottom.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        direction: {
          type: Type.STRING,
          enum: ['down', 'up', 'top', 'bottom'],
          description: 'Direction to scroll.'
        },
        amount: {
          type: Type.NUMBER,
          description: 'Pixels to scroll for "up" or "down" (default 650).'
        }
      },
      required: ['direction']
    }
  },
  {
    name: 'browser_extract_text',
    description: 'Extracts visible page text, title, current URL, and top links from the active Playwright page (or a specific CSS selector).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        selector: {
          type: Type.STRING,
          description: 'Optional CSS selector to scope extraction (defaults to document.body).'
        },
        maxLength: {
          type: Type.NUMBER,
          description: 'Maximum characters to return (default 6000).'
        }
      }
    }
  },
  {
    name: 'browser_take_screenshot',
    description: 'Captures a screenshot of the active Playwright Chromium page (desktop or mobile viewport) as a base64 data URL.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fullPage: {
          type: Type.BOOLEAN,
          description: 'Capture full scrollable page when true, otherwise current viewport.'
        },
        format: {
          type: Type.STRING,
          enum: ['jpeg', 'png'],
          description: 'Image format (default "jpeg").'
        }
      }
    }
  },
  {
    name: 'browser_set_viewport',
    description: 'Switches the Playwright Chromium browser between "desktop" (1440x900) and "mobile" (390x844 touch) viewports.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        viewport: {
          type: Type.STRING,
          enum: ['desktop', 'mobile'],
          description: 'Target viewport mode.'
        }
      },
      required: ['viewport']
    }
  },
  {
    name: 'browser_close',
    description: 'Closes the active Playwright Chromium browser instance to free memory when the task is complete.',
    parameters: {
      type: Type.OBJECT,
      properties: {}
    }
  }
];

/**
 * Lowercase JSON Schema format for Gemini Interactions API (`ai.interactions.create`).
 */
export const browserToolJsonSchemas = [
  {
    type: 'function',
    name: 'browser_navigate',
    description: 'Opens or navigates Chromium to a public http/https URL (supports desktop or mobile viewport).',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Public http:// or https:// URL.' },
        viewport: { type: 'string', enum: ['desktop', 'mobile'] }
      },
      required: ['url']
    }
  },
  {
    type: 'function',
    name: 'browser_click',
    description: 'Clicks an element matching a CSS or Playwright text selector.',
    parameters: {
      type: 'object',
      properties: {
        selector: { type: 'string' }
      },
      required: ['selector']
    }
  },
  {
    type: 'function',
    name: 'browser_type',
    description: 'Types text into an input/textarea matching a selector (blocks password/card fields).',
    parameters: {
      type: 'object',
      properties: {
        selector: { type: 'string' },
        text: { type: 'string' },
        pressEnter: { type: 'boolean' }
      },
      required: ['selector', 'text']
    }
  },
  {
    type: 'function',
    name: 'browser_scroll',
    description: 'Scrolls the active page up, down, top, or bottom.',
    parameters: {
      type: 'object',
      properties: {
        direction: { type: 'string', enum: ['down', 'up', 'top', 'bottom'] },
        amount: { type: 'number' }
      },
      required: ['direction']
    }
  },
  {
    type: 'function',
    name: 'browser_extract_text',
    description: 'Extracts visible text and top links from the active page or a selector.',
    parameters: {
      type: 'object',
      properties: {
        selector: { type: 'string' },
        maxLength: { type: 'number' }
      }
    }
  },
  {
    type: 'function',
    name: 'browser_take_screenshot',
    description: 'Captures a base64 screenshot of the active page.',
    parameters: {
      type: 'object',
      properties: {
        fullPage: { type: 'boolean' },
        format: { type: 'string', enum: ['jpeg', 'png'] }
      }
    }
  },
  {
    type: 'function',
    name: 'browser_set_viewport',
    description: 'Switches between desktop (1440x900) and mobile (390x844) viewports.',
    parameters: {
      type: 'object',
      properties: {
        viewport: { type: 'string', enum: ['desktop', 'mobile'] }
      },
      required: ['viewport']
    }
  },
  {
    type: 'function',
    name: 'browser_close',
    description: 'Closes the Playwright Chromium browser.',
    parameters: {
      type: 'object',
      properties: {}
    }
  }
];

export const PLAYWRIGHT_TOOL_NAMES = new Set(browserToolDeclarations.map((t) => t.name));
