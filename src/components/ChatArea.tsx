import React, { useState, useRef, useEffect, useCallback, useLayoutEffect, createContext, useContext } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import { getApiUrl, safeApiFetch } from '../lib/api';
import { db } from '../lib/firebase';
import { collection, addDoc, setDoc, serverTimestamp, query, orderBy, onSnapshot, getDocs, doc, updateDoc, getDoc } from 'firebase/firestore';
import { 
  Sparkles, 
  Send, 
  Mic, 
  MicOff, 
  Clock, 
  Languages, 
  Volume2, 
  Copy, 
  Check, 
  AlertCircle,
  HelpCircle,
  Loader2,
  Lock,
  Globe,
  CloudSun,
  Smile,
  ChevronDown,
  Plus,
  Search,
  Compass,
  Paperclip,
  X,
  Menu,
  Play,
  Pause,
  Brain,
  Image,
  Download,
  Cpu,
  Zap,
  Square,
  Map
} from 'lucide-react';
import { Message, UserSettings, Conversation, stripMarkdown } from '../types';
import VoiceVisualizer from './VoiceVisualizer';

interface ChatAreaProps {
  settings: UserSettings;
  currentUser: any;
  currentChatId: string | null;
  setCurrentChatId: (id: string | null) => void;
  onRefreshConversations: () => void;
  activeModule: string;
  setActiveModule: (module: string) => void;
  onUpdateSettings?: (newSettings: Partial<UserSettings>) => void;
  isSidebarOpen?: boolean;
  setIsSidebarOpen?: (open: boolean) => void;
  userPlan?: 'free' | 'pro' | 'max';
  onOpenUpgrade?: () => void;
  onOpenAuth?: () => void;
}

function generateSmartOfflineFallback(promptText: string): string {
  const lower = promptText.toLowerCase().trim();

  if (lower.includes('hello') || lower.includes('hi') || lower.includes('hey')) {
    return "Greetings! I am Vibranium AI. How may I assist you with your project, coding, or queries today?";
  }

  if (lower.includes('joke')) {
    const jokes = [
      "Why do programmers prefer dark mode? Because light attracts bugs!",
      "A SQL query walks into a bar, walks up to two tables and asks, 'Can I join you?'",
      "There are 10 types of people in the world: those who understand binary, and those who don't.",
      "How many programmers does it take to change a light bulb? None, that's a hardware problem."
    ];
    return jokes[Math.floor(Math.random() * jokes.length)];
  }

  if (lower.includes('code') || lower.includes('python') || lower.includes('javascript') || lower.includes('react') || lower.includes('function') || lower.includes('bug')) {
    return `Here is a structured template for your query regarding **"${promptText.substring(0, 40)}"**:

\`\`\`typescript
// Vibranium AI Offline Helper
function executeTask(input: string): { status: string; result: string } {
  console.log("Processing task:", input);
  return {
    status: "success",
    result: "Task processed successfully."
  };
}
\`\`\`

If you have specific code snippet requirements, please specify the language or framework!`;
  }

  return `I have processed your query: **"${promptText}"**

### Key Takeaways & Analysis:
- **Core Intent**: Addressing your request regarding "${promptText.substring(0, 60)}...".
- **Status**: Standby mode.
- **Action Step**: Please ensure your network connection is active for live Google Gemini Cloud generation.`;
}

const TOP_AI_MODELS = [
  { id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen', isFree: true, tag: 'Free' },
  { id: 'gemini-3-5-flash-lite', name: 'Gemini 3.5 Flash Lite', isFree: true, tag: 'Free' },
  { id: 'gemini-3.1-pro-preview', name: 'Gemini 3.1 Pro (Vision)', isFree: false, tag: 'Pro' },
  { id: 'sonar-2', name: 'Sonar 2', isFree: false, tag: 'Pro' },
  { id: 'gpt-5-6-terra', name: 'GPT-5.6 Terra', isFree: false, tag: 'Pro' },
  { id: 'gpt-oss', name: 'GPT-OSS (OpenAI)', isFree: false, tag: 'Pro' },
  { id: 'gpt-5-6-sol', name: 'GPT-5.6 Sol', isFree: false, tag: 'Max' },
  { id: 'claude-sonnet-5', name: 'Claude Sonnet 5', isFree: false, tag: 'Pro' },
  { id: 'claude-opus-5', name: 'Claude Opus 5', isFree: false, tag: 'Max' },
  { id: 'glm-5-2', name: 'GLM 5.2', isFree: false, tag: 'Pro' },
  { id: 'kimi-k3', name: 'Kimi K3', isFree: false, tag: 'Pro' },
  { id: 'grok-4-5', name: 'Grok 4.5', isFree: false, tag: 'Pro' },
  { id: 'nemotron-3-ultra', name: 'Nemotron 3 Ultra', isFree: false, tag: 'Max' },
  { id: 'gemma-4', name: 'Google Gemma 4', isFree: false, tag: 'Max' },
];

const CodeBlockContext = createContext<boolean>(false);

const CODE_LANGUAGE_LABELS: Record<string, string> = {
  ts: 'TypeScript',
  typescript: 'TypeScript',
  tsx: 'TSX',
  js: 'JavaScript',
  javascript: 'JavaScript',
  jsx: 'JSX',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  py: 'Python',
  python: 'Python',
  'python-repl': 'Python',
  java: 'Java',
  cpp: 'C++',
  'c++': 'C++',
  cxx: 'C++',
  cc: 'C++',
  hpp: 'C++',
  c: 'C',
  h: 'C',
  cs: 'C#',
  csharp: 'C#',
  html: 'HTML',
  htm: 'HTML',
  xml: 'XML',
  svg: 'SVG',
  css: 'CSS',
  scss: 'SCSS',
  sass: 'Sass',
  less: 'Less',
  json: 'JSON',
  json5: 'JSON',
  jsonc: 'JSON',
  bash: 'Bash',
  sh: 'Shell',
  zsh: 'Zsh',
  shell: 'Shell',
  sql: 'SQL',
  mysql: 'SQL',
  postgres: 'PostgreSQL',
  postgresql: 'PostgreSQL',
  sqlite: 'SQL',
  yaml: 'YAML',
  yml: 'YAML',
  md: 'Markdown',
  markdown: 'Markdown',
  go: 'Go',
  golang: 'Go',
  rs: 'Rust',
  rust: 'Rust',
  rb: 'Ruby',
  ruby: 'Ruby',
  php: 'PHP',
  swift: 'Swift',
  kt: 'Kotlin',
  kotlin: 'Kotlin',
  graphql: 'GraphQL',
  gql: 'GraphQL',
  ini: 'INI',
  toml: 'TOML',
  env: 'ENV',
  diff: 'Diff',
  patch: 'Diff',
  lua: 'Lua',
  r: 'R',
  perl: 'Perl',
  pl: 'Perl',
  makefile: 'Makefile',
  mk: 'Makefile',
  dockerfile: 'Dockerfile',
  docker: 'Dockerfile',
  powershell: 'PowerShell',
  ps1: 'PowerShell',
  pwsh: 'PowerShell',
  dart: 'Dart',
  scala: 'Scala',
  objectivec: 'Objective-C',
  objc: 'Objective-C',
  vbnet: 'VB.NET',
  wasm: 'WebAssembly',
  arduino: 'Arduino',
  latex: 'LaTeX',
  tex: 'LaTeX',
};

function formatCodeLanguageLabel(rawLang?: string | null): string {
  if (!rawLang) return 'Plain Text';
  const normalized = rawLang.trim().toLowerCase();
  if (!normalized || ['text', 'txt', 'plaintext', 'plain', 'none', 'nohighlight'].includes(normalized)) {
    return 'Plain Text';
  }
  return CODE_LANGUAGE_LABELS[normalized] || 'Plain Text';
}

function extractTextFromHast(node: any): string {
  if (!node) return '';
  if (typeof node.value === 'string') return node.value;
  if (Array.isArray(node.children)) {
    return node.children.map(extractTextFromHast).join('');
  }
  return '';
}

function extractTextFromReactNode(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractTextFromReactNode).join('');
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractTextFromReactNode(node.props.children);
  }
  return '';
}

function extractLanguageFromClassName(className: unknown): string | null {
  const list = Array.isArray(className)
    ? className.join(' ')
    : typeof className === 'string'
    ? className
    : '';
  const match = list.match(/(?:^|\s)language-([^\s]+)/i);
  return match ? match[1] : null;
}

const MarkdownCode: React.FC<React.HTMLAttributes<HTMLElement> & { node?: any }> = ({
  className,
  children,
  node: _node,
  ...props
}) => {
  const isInsidePre = useContext(CodeBlockContext);

  if (isInsidePre) {
    return (
      <code
        {...props}
        className={`vibranium-code-element ${className || ''}`.trim()}
      >
        {children}
      </code>
    );
  }

  return (
    <code
      {...props}
      className="vibranium-inline-code bg-zinc-950/90 px-1.5 py-0.5 rounded-md font-mono text-[12px] text-indigo-300 border border-zinc-800/80 break-words"
    >
      {children}
    </code>
  );
};

interface MarkdownCodeBlockProps {
  node?: any;
  children?: React.ReactNode;
}

const MarkdownCodeBlock: React.FC<MarkdownCodeBlockProps> = ({ node, children }) => {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const hastCodeNode = Array.isArray(node?.children)
    ? node.children.find((child: any) => child?.tagName === 'code') || node
    : node;

  let rawLang = extractLanguageFromClassName(hastCodeNode?.properties?.className);
  if (!rawLang && React.isValidElement<{ className?: string }>(children)) {
    rawLang = extractLanguageFromClassName(children.props.className);
  }
  const languageLabel = formatCodeLanguageLabel(rawLang);

  const rawCodeFromHast = extractTextFromHast(hastCodeNode);
  const rawCode = (rawCodeFromHast || extractTextFromReactNode(children)).replace(/\n$/, '');

  const handleCopyCode = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(rawCode);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = rawCode;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        textarea.style.pointerEvents = 'none';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch (err) {
        console.error('Failed to copy code block:', err);
        return;
      }
    }

    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      setCopied(false);
    }, 2000);
  };

  return (
    <CodeBlockContext.Provider value={true}>
      <div className="vibranium-code-block my-3 w-full max-w-full rounded-xl overflow-hidden border border-zinc-800 bg-[#0d0f14] shadow-md">
        <div className="vibranium-code-header flex items-center justify-between gap-3 px-3.5 py-2 bg-[#161821] border-b border-zinc-800/80 select-none">
          <span className="vibranium-code-lang text-[11.5px] font-medium text-zinc-300 tracking-wide truncate">
            {languageLabel}
          </span>
          <button
            type="button"
            onClick={handleCopyCode}
            aria-label={copied ? 'Copied code' : 'Copy code'}
            className={`vibranium-code-copy-btn flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
              copied ? 'is-copied text-emerald-400' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 shrink-0" />
                <span>Copy Code</span>
              </>
            )}
          </button>
        </div>
        <div className="vibranium-code-scroll w-full overflow-x-auto">
          <pre className="vibranium-code-pre m-0 min-h-[2.5rem]">{children}</pre>
        </div>
      </div>
    </CodeBlockContext.Provider>
  );
};

export default function ChatArea({
  settings,
  currentUser,
  currentChatId,
  setCurrentChatId,
  onRefreshConversations,
  activeModule,
  setActiveModule,
  onUpdateSettings,
  isSidebarOpen = false,
  setIsSidebarOpen,
  userPlan = 'free',
  onOpenUpgrade,
  onOpenAuth
}: ChatAreaProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isVoicePaused, setIsVoicePaused] = useState(false);
  const [loadingResponse, setLoadingResponse] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Model selection states
  const [selectedModelId, setSelectedModelId] = useState('gemini-4-hydrogen');
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);
  const [hoveredModelId, setHoveredModelId] = useState<string | null>(null);
  const [showProPopover, setShowProPopover] = useState(false);
  const [popoverTop, setPopoverTop] = useState<number>(28);

  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const newlyCreatedChatIdsRef = useRef<Set<string>>(new Set());
  const pendingOptimisticRef = useRef<Record<string, Array<Message & { clientMsgId?: string }>>>({});

  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setLoadingResponse(false);
    showToast("Generation stopped");
  };

  // Auto fallback to free model if current user's plan is free or restricted
  useEffect(() => {
    const selectedModelObj = TOP_AI_MODELS.find(m => m.id === selectedModelId);
    if (selectedModelObj && !selectedModelObj.isFree) {
      const isLocked = (userPlan === 'free') || (userPlan === 'pro' && selectedModelObj.tag === 'Max');
      if (isLocked) {
        setSelectedModelId('gemini-4-hydrogen');
      }
    }
  }, [userPlan, selectedModelId]);

  const updatePopoverPosition = useCallback((modelId: string) => {
    const itemEl = document.getElementById(`model-item-${modelId}`);
    const dropdownEl = document.getElementById('model-dropdown-container');
    const popoverEl = document.getElementById('model-hover-upgrade-popover');

    if (itemEl && dropdownEl) {
      const itemRect = itemEl.getBoundingClientRect();
      const dropdownRect = dropdownEl.getBoundingClientRect();
      const relativeTop = itemRect.top - dropdownRect.top;

      const popoverHeight = popoverEl ? popoverEl.getBoundingClientRect().height : 135;
      const dropdownHeight = dropdownRect.height;

      const maxTop = Math.max(0, dropdownHeight - popoverHeight);
      const clampedTop = Math.max(0, Math.min(relativeTop, maxTop));

      setPopoverTop(clampedTop);
    }
  }, []);

  useLayoutEffect(() => {
    if (hoveredModelId) {
      updatePopoverPosition(hoveredModelId);
      const id = requestAnimationFrame(() => updatePopoverPosition(hoveredModelId));
      return () => cancelAnimationFrame(id);
    }
  }, [hoveredModelId, updatePopoverPosition]);

  const handleModelMouseEnter = (modelId: string) => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    setHoveredModelId(modelId);
    updatePopoverPosition(modelId);
  };

  const handleModelMouseLeave = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
    hoverTimeoutRef.current = setTimeout(() => {
      setHoveredModelId(null);
    }, 300);
  };

  const handlePopoverMouseEnter = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
  };

  const handlePopoverMouseLeave = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
    }
    hoverTimeoutRef.current = setTimeout(() => {
      setHoveredModelId(null);
    }, 200);
  };

  const isListeningRef = useRef(false);
  const isVoicePausedRef = useRef(false);

  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  useEffect(() => {
    isVoicePausedRef.current = isVoicePaused;
  }, [isVoicePaused]);

  // Web Search, Deep Research and File Attachment states
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [deepResearchEnabled, setDeepResearchEnabled] = useState(false);
  const [thinkingModeEnabled, setThinkingModeEnabled] = useState(false);
  const [imageModeEnabled, setImageModeEnabled] = useState(false);
  const [mapsGroundingEnabled, setMapsGroundingEnabled] = useState(false);
  const [isPlusDropdownOpen, setIsPlusDropdownOpen] = useState(false);
  const [attachedFile, setAttachedFile] = useState<{ name: string; content?: string; type?: string; base64?: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Full screen expanded image viewer lightbox state and listener
  const [lightboxImage, setLightboxImage] = useState<{ src: string; alt: string } | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  useEffect(() => {
    const handleEscapeKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxImage(null);
      }
    };
    window.addEventListener('keydown', handleEscapeKey);
    return () => window.removeEventListener('keydown', handleEscapeKey);
  }, []);

  // Geolocation & Weather States
  const [locationContext, setLocationContext] = useState<{
    lat: number;
    lon: number;
    city: string;
    region: string;
    country: string;
    weather: string;
    temperature: string;
    apparentTemperature: string;
    humidity: string;
    windSpeed: string;
    rawWeatherData?: any;
  } | null>(null);
  const [isLocating, setIsLocating] = useState(false);

  // Auto-detect IP location and weather context silently on mount, prioritizing high-accuracy browser Geolocation
  useEffect(() => {
    const autoDetectLocationObj = async () => {
      try {
        const res = await fetch('https://ipapi.co/json/');
        if (res.ok) {
          const data = await res.json();
          if (data && data.latitude && data.longitude) {
            let weatherDesc = "Clear/Overcast";
            let temperature = "N/A";
            let apparentTemperature = "N/A";
            let humidity = "N/A";
            let windSpeed = "N/A";
            let weatherData: any = null;
            try {
              const weatherRes = await fetch(
                `https://api.open-meteo.com/v1/forecast?latitude=${data.latitude}&longitude=${data.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto`
              );
              if (weatherRes.ok) {
                weatherData = await weatherRes.json();
                const current = weatherData.current || {};
                weatherDesc = getWeatherDescriptionFromCode(current.weather_code || 0);
                temperature = `${current.temperature_2m ?? 'N/A'}°C`;
                apparentTemperature = `${current.apparent_temperature ?? 'N/A'}°C`;
                humidity = `${current.relative_humidity_2m ?? 'N/A'}%`;
                windSpeed = `${current.wind_speed_10m ?? 'N/A'} km/h`;
              }
            } catch (err) {
              console.warn("Silent weather lookup failed:", err);
            }

            setLocationContext({
              lat: data.latitude,
              lon: data.longitude,
              city: data.city || "your area",
              region: data.region || "",
              country: data.country_name || "",
              weather: weatherDesc,
              temperature,
              apparentTemperature,
              humidity,
              windSpeed,
              rawWeatherData: weatherData
            });
          }
        }
      } catch (err) {
        console.warn("Auto IP location detection failed:", err);
      }
    };

    const initLocation = async () => {
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          async (position) => {
            const lat = position.coords.latitude;
            const lon = position.coords.longitude;
            try {
              const weatherRes = await fetch(
                `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto`
              );
              const weatherData = await weatherRes.json();
              let city = "your local area";
              let region = "";
              let country = "";
              try {
                const geoRes = await fetch(
                  `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`,
                  { headers: { "Accept-Language": "en" } }
                );
                if (geoRes.ok) {
                  const geoData = await geoRes.json();
                  const addr = geoData.address || {};
                  city = addr.city || addr.town || addr.village || addr.suburb || addr.municipality || "your area";
                  region = addr.state || addr.region || "";
                  country = addr.country || "";
                }
              } catch (geoErr) {
                console.warn("OSM reverse geocoding failed:", geoErr);
              }
              const current = weatherData.current || {};
              const weatherDesc = getWeatherDescriptionFromCode(current.weather_code || 0);
              setLocationContext({
                lat,
                lon,
                city,
                region,
                country,
                weather: weatherDesc,
                temperature: `${current.temperature_2m ?? 'N/A'}°C`,
                apparentTemperature: `${current.apparent_temperature ?? 'N/A'}°C`,
                humidity: `${current.relative_humidity_2m ?? 'N/A'}%`,
                windSpeed: `${current.wind_speed_10m ?? 'N/A'} km/h`,
                rawWeatherData: weatherData
              });
            } catch (err) {
              console.warn("Weather fetch from GPS failed, falling back to IP:", err);
              autoDetectLocationObj();
            }
          },
          (err) => {
            console.log("Geolocation permission denied/timeout, falling back to IP:", err);
            autoDetectLocationObj();
          },
          { enableHighAccuracy: true, timeout: 5000, maximumAge: 600000 }
        );
      } else {
        autoDetectLocationObj();
      }
    };

    initLocation();
  }, []);

  // Weather code helper
  const getWeatherDescriptionFromCode = (code: number): string => {
    if (code === 0) return "Clear Sky";
    if (code === 1 || code === 2 || code === 3) return "Mainly Clear, Partly Cloudy, or Overcast";
    if (code === 45 || code === 48) return "Foggy";
    if (code === 51 || code === 53 || code === 55) return "Drizzle";
    if (code === 61 || code === 63 || code === 65) return "Rainy";
    if (code === 71 || code === 73 || code === 75) return "Snowy";
    if (code === 80 || code === 81 || code === 82) return "Rain Showers";
    if (code === 95 || code === 96 || code === 99) return "Thunderstorm";
    return "Cloudy/Varying";
  };

  const fetchLocationAndWeather = async (): Promise<any> => {
    if (!navigator.geolocation) {
      console.warn("Geolocation is not supported by this browser.");
      return null;
    }
    setIsLocating(true);
    showToast("Requesting location access for accurate weather report...");
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lon = position.coords.longitude;
          try {
            const weatherRes = await fetch(
              `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,wind_speed_10m&timezone=auto`
            );
            const weatherData = await weatherRes.json();
            
            let city = "your local area";
            let region = "";
            let country = "";
            try {
              const geoRes = await fetch(
                `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`,
                {
                  headers: { "Accept-Language": "en" }
                }
              );
              if (geoRes.ok) {
                const geoData = await geoRes.json();
                const addr = geoData.address || {};
                city = addr.city || addr.town || addr.village || addr.suburb || addr.municipality || "your area";
                region = addr.state || addr.region || "";
                country = addr.country || "";
              }
            } catch (geoErr) {
              console.warn("Reverse geocoding failed:", geoErr);
            }

            const current = weatherData.current || {};
            const weatherDesc = getWeatherDescriptionFromCode(current.weather_code || 0);

            const context = {
              lat,
              lon,
              city,
              region,
              country,
              weather: weatherDesc,
              temperature: `${current.temperature_2m ?? 'N/A'}°C`,
              apparentTemperature: `${current.apparent_temperature ?? 'N/A'}°C`,
              humidity: `${current.relative_humidity_2m ?? 'N/A'}%`,
              windSpeed: `${current.wind_speed_10m ?? 'N/A'} km/h`,
              rawWeatherData: weatherData
            };
            setLocationContext(context);
            setIsLocating(false);
            showToast(`Location detected: ${city}`);
            resolve(context);
          } catch (err) {
            console.error("Failed to fetch weather or reverse geocode:", err);
            setIsLocating(false);
            resolve(null);
          }
        },
        (error) => {
          console.warn("Geolocation permission denied/failed:", error);
          setIsLocating(false);
          showToast("Location access denied or unavailable.");
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
      );
    });
  };

  // Custom Toast state
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeoutRef = useRef<any>(null);

  const showToast = (msg: string) => {
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    setToastMessage(msg);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  // Translation dropdown states for message bubbles
  const [translatingMessageId, setTranslatingMessageId] = useState<string | null>(null);
  const [messageTargetLang, setMessageTargetLang] = useState('es');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const initialInputRef = useRef<string>('');

  const getConversationsKey = (id?: string) => {
    if (currentUser) {
      if (id && !id.startsWith('local_')) {
        return null;
      }
      return `vibranium_user_${currentUser.uid}_conversations`;
    }
    return 'vibranium_guest_conversations';
  };

  // Helper to extract numeric timestamp in ms for sorting
  const getMessageTime = (m: Message): number => {
    if (!m || !m.timestamp) return 0;
    if (typeof m.timestamp === 'number') return m.timestamp;
    if (typeof m.timestamp === 'string') {
      const parsed = new Date(m.timestamp).getTime();
      return isNaN(parsed) ? 0 : parsed;
    }
    if (m.timestamp instanceof Date) return m.timestamp.getTime();
    if (typeof (m.timestamp as any).toMillis === 'function') return (m.timestamp as any).toMillis();
    if (typeof (m.timestamp as any).seconds === 'number') return (m.timestamp as any).seconds * 1000;
    return 0;
  };

  const mergePendingOptimistic = (chatId: string, baseList: Message[]): Message[] => {
    const pending = pendingOptimisticRef.current[chatId];
    if (!pending || pending.length === 0) return baseList;
    const unresolved = pending.filter((opt) =>
      !baseList.some((m: any) =>
        (opt.clientMsgId && m.clientMsgId === opt.clientMsgId) ||
        m.id === opt.id
      )
    );
    pendingOptimisticRef.current[chatId] = unresolved;
    if (unresolved.length === 0) return baseList;
    const merged = [...baseList, ...unresolved];
    merged.sort((a, b) => {
      const tA = getMessageTime(a);
      const tB = getMessageTime(b);
      if (tA !== tB && tA > 0 && tB > 0) return tA - tB;
      if (tA > 0 && tB === 0) return -1;
      if (tA === 0 && tB > 0) return 1;
      if (a.role === 'user' && b.role === 'assistant') return -1;
      if (a.role === 'assistant' && b.role === 'user') return 1;
      return 0;
    });
    return merged;
  };

  // Load chat messages from Firestore (live subscription) or LocalStorage
  useEffect(() => {
    if (!currentChatId) {
      setMessages([]);
      return;
    }

    let isMounted = true;
    let unsubscribe: (() => void) | null = null;
    let sharedChecked = false;
    const isLocallyCreatedOrLocal =
      newlyCreatedChatIdsRef.current.has(currentChatId) ||
      currentChatId.startsWith('local_') ||
      currentChatId.startsWith('conv_');

    const tryLoadSharedConversation = async (): Promise<boolean> => {
      if (sharedChecked || isLocallyCreatedOrLocal) return false;
      sharedChecked = true;
      try {
        const sharedRef = doc(db, 'shared_conversations', currentChatId);
        const sharedSnap = await getDoc(sharedRef);
        if (isMounted && sharedSnap.exists()) {
          const data = sharedSnap.data();
          if (data.ownerId !== currentUser?.uid && data.messages && Array.isArray(data.messages)) {
            const list = [...data.messages];
            list.sort((a, b) => getMessageTime(a) - getMessageTime(b));
            setMessages(mergePendingOptimistic(currentChatId, list));
            return true;
          }
        }
      } catch (err) {
        console.warn("Shared chat check skipped:", err);
      }
      return false;
    };

    const loadLocalFallback = () => {
      const localMsg = localStorage.getItem(`vibranium_msg_${currentChatId}`);
      if (localMsg) {
        try {
          const list: Message[] = JSON.parse(localMsg);
          list.sort((a, b) => getMessageTime(a) - getMessageTime(b));
          setMessages(mergePendingOptimistic(currentChatId, list));
          return true;
        } catch (e) {
          setMessages(mergePendingOptimistic(currentChatId, []));
          return false;
        }
      }
      setMessages(mergePendingOptimistic(currentChatId, []));
      return false;
    };

    if (currentUser && !currentChatId.startsWith('local_')) {
      try {
        // Subscribe immediately without blocking on shared_conversations getDoc
        const msgQuery = query(
          collection(db, 'users', currentUser.uid, 'conversations', currentChatId, 'messages'),
          orderBy('timestamp', 'asc')
        );

        unsubscribe = onSnapshot(msgQuery, async (snapshot) => {
          if (!isMounted) return;
          const list: Message[] = [];
          snapshot.forEach((docSnap) => {
            // Use serverTimestamps: 'estimate' so pending writes don't evaluate to null
            const data = docSnap.data({ serverTimestamps: 'estimate' });
            list.push({ id: docSnap.id, ...data } as Message);
          });

          if (list.length === 0 && !isLocallyCreatedOrLocal && (pendingOptimisticRef.current[currentChatId]?.length || 0) === 0) {
            const loadedShared = await tryLoadSharedConversation();
            if (loadedShared || !isMounted) return;
          }

          // Explicitly sort list chronologically so user prompt comes before assistant answer
          list.sort((a, b) => {
            const tA = getMessageTime(a);
            const tB = getMessageTime(b);
            if (tA !== tB && tA > 0 && tB > 0) return tA - tB;
            if (tA > 0 && tB === 0) return -1;
            if (tA === 0 && tB > 0) return 1;
            // If timestamps are equal or missing, ensure user prompt comes before assistant response
            if (a.role === 'user' && b.role === 'assistant') return -1;
            if (a.role === 'assistant' && b.role === 'user') return 1;
            return 0;
          });

          setMessages(mergePendingOptimistic(currentChatId, list));
        }, (err) => {
          console.error("Firestore message subscription failed:", err);
          if (!isMounted) return;
          if (!loadLocalFallback()) {
            tryLoadSharedConversation();
          }
        });
      } catch (e) {
        console.error("Failed to construct Firestore message subscription query:", e);
        if (!loadLocalFallback()) {
          tryLoadSharedConversation();
        }
      }
    } else {
      const hasLocal = loadLocalFallback();
      if (!hasLocal && !isLocallyCreatedOrLocal) {
        tryLoadSharedConversation();
      }
    }

    return () => {
      isMounted = false;
      if (unsubscribe) unsubscribe();
    };
  }, [currentChatId, currentUser]);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loadingResponse]);

  // Speech Recognition Hook
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      // Do not hardcode lang to en-US. Leaving it unset/empty allows Web Speech API to automatically use browser, system locale, and capture multilingual spoken languages natively.
      rec.lang = '';

      rec.onresult = (event: any) => {
        let spokenText = '';
        for (let i = 0; i < event.results.length; ++i) {
          spokenText += event.results[i][0].transcript + ' ';
        }
        
        spokenText = spokenText.trim();
        const prefix = initialInputRef.current ? initialInputRef.current.trim() + ' ' : '';
        setInput(prefix + spokenText);
      };

      rec.onend = () => {
        if (!isVoicePausedRef.current) {
          setIsListening(false);
          setIsVoicePaused(false);
        }
      };

      rec.onerror = (err: any) => {
        console.error("Speech dictation error:", err);
        let errorMsg = "Speech dictation error occurred.";
        
        if (err.error === 'not-allowed') {
          errorMsg = "Microphone access blocked. Click the address bar icon to allow mic permissions, or open the app in a new tab if running in an iframe!";
        } else if (err.error === 'no-speech') {
          errorMsg = "No speech detected. Please speak clearly into your microphone.";
        } else if (err.error === 'audio-capture') {
          errorMsg = "No microphone was found. Please plug in a microphone and try again.";
        } else if (err.error === 'network') {
          errorMsg = "Network connection error during speech recognition.";
        } else if (err.error) {
          errorMsg = `Speech dictation error: ${err.error}. Ensure microphone permissions are active.`;
        }
        
        showToast(errorMsg);
        
        if (!isVoicePausedRef.current) {
          setIsListening(false);
          setIsVoicePaused(false);
        }
      };

      recognitionRef.current = rec;
    }
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      alert('Voice dictation is not supported on this browser.');
      return;
    }

    if (isListening) {
      setIsListening(false);
      setIsVoicePaused(false);
      try {
        recognitionRef.current.stop();
      } catch (e) {}
    } else {
      initialInputRef.current = input;
      setIsListening(true);
      setIsVoicePaused(false);
      try {
        recognitionRef.current.start();
      } catch (e) {}
    }
  };

  const toggleVoicePause = () => {
    if (!recognitionRef.current) return;

    if (isVoicePaused) {
      initialInputRef.current = input;
      setIsVoicePaused(false);
      try {
        recognitionRef.current.start();
      } catch (err) {
        console.warn("Speech recognition failed to resume:", err);
      }
    } else {
      setIsVoicePaused(true);
      try {
        recognitionRef.current.stop();
      } catch (err) {
        console.warn("Speech recognition failed to pause:", err);
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const fileExtension = file.name.split('.').pop()?.toLowerCase() || '';
    const reader = new FileReader();
    
    // Check if the file is a plain text/code file
    const isTextFile = 
      (file.type && (file.type.startsWith('text/') || file.type === 'application/json' || file.type === 'application/xml')) ||
      ['txt', 'js', 'jsx', 'ts', 'tsx', 'json', 'md', 'csv', 'html', 'css', 'xml', 'py', 'java', 'c', 'cpp', 'sh', 'log', 'yaml', 'yml'].includes(fileExtension);

    reader.onload = (event) => {
      const resultStr = event.target?.result as string;
      if (isTextFile) {
        setAttachedFile({
          name: file.name,
          content: resultStr,
          type: file.type || 'text/plain'
        });
      } else {
        // It's a binary file (Image, PDF, Word, Excel, PPT, Audio, Video, etc.)
        const base64 = resultStr.split(',')[1];
        setAttachedFile({
          name: file.name,
          content: resultStr, // base64 Data URL
          type: file.type || 'application/octet-stream',
          base64: base64
        });
      }
      showToast(`Attached file: ${file.name}`);
    };

    if (isTextFile) {
      reader.readAsText(file);
    } else {
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  // Smart Title Synthesizer for instant clean titles
  const generateSmartTitle = (rawText: string): string => {
    if (!rawText || !rawText.trim()) return 'New Conversation';
    
    let cleaned = rawText.trim();
    cleaned = cleaned.replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');
    const lower = cleaned.toLowerCase();
    
    const prefixes = [
      'generate an image of', 'generate an image', 'create an image of', 'create an image',
      'draw an image of', 'draw a', 'picture of', 'make an image of',
      'can you help me with', 'can you help me', 'can you write a', 'can you write', 'can you explain',
      'can you', 'could you please', 'could you', 'please help me to', 'please help me',
      'please write a', 'please write', 'please generate', 'please',
      'how to fix', 'how to create', 'how to make', 'how to build', 'how to', 'how do i', 'how can i',
      'i want to create', 'i want to build', 'i want to', 'i need to', 'i need a',
      'tell me about', 'what is the', 'what is', 'what are the', 'what are', 'explain the', 'explain',
      'give me a list of', 'give me a', 'give me', 'write a python script for', 'write a python script to',
      'write a script for', 'write code for', 'write code to', 'write a'
    ];

    for (const p of prefixes) {
      if (lower.startsWith(p + ' ')) {
        cleaned = cleaned.substring(p.length).trim();
        break;
      }
    }

    cleaned = cleaned.replace(/^[^\w]+/, '');
    if (!cleaned) cleaned = rawText.trim();

    const words = cleaned.split(/\s+/).slice(0, 6);
    const capitalized = words.map((word) => {
      if (word.length <= 2 && ['a', 'an', 'in', 'on', 'at', 'to', 'of', 'for', 'or', 'and', 'is'].includes(word.toLowerCase())) {
        return word.toLowerCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    }).join(' ');

    let finalTitle = capitalized.substring(0, 36).trim();
    if (capitalized.length > 36) finalTitle += '...';
    if (finalTitle.length > 0) {
      finalTitle = finalTitle.charAt(0).toUpperCase() + finalTitle.slice(1);
    }

    return finalTitle || 'New Conversation';
  };

  // AI-powered title generator (ChatGPT style)
  const generateAiTitleAsync = async (convId: string, userPrompt: string) => {
    const titleStartPerf = performance.now();
    try {
      const res = await safeApiFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          modelId: 'gemini-3.5-flash-lite',
          messages: [
            {
              role: 'user',
              content: `Create a unique, highly concise 2 to 5 word topic title (like ChatGPT) for a chat conversation that begins with this user message:\n"${userPrompt.substring(0, 200)}"\n\nRules:\n- Respond with ONLY the raw title text.\n- Do NOT use quotation marks, punctuation, or any introductory text.\n- Keep it under 35 characters in Title Case.`
            }
          ],
          clientTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          clientLocalDateString: new Date().toLocaleString(),
          clientFormattedDate: new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
          clientFormattedTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'short' })
        })
      });

      if (res.ok) {
        const data = await res.json();
        let aiTitle = (data.content || data.reply || '').trim();
        aiTitle = aiTitle.replace(/^["'«]+|["'»]+$/g, '').replace(/\.$/, '').trim();
        if (aiTitle && aiTitle.length >= 3 && aiTitle.length <= 40) {
          if (currentUser && !convId.startsWith('local_')) {
            try {
              await updateDoc(doc(db, 'users', currentUser.uid, 'conversations', convId), {
                title: aiTitle,
                updatedAt: serverTimestamp()
              });
            } catch (err) {
              console.warn("Failed to update AI title in Firestore, falling back to local:", err);
              const existingKey = getConversationsKey(convId);
              const existing = existingKey ? localStorage.getItem(existingKey) : null;
              if (existing) {
                try {
                  const list = JSON.parse(existing) as Conversation[];
                  const updated = list.map(c => c.id === convId ? { ...c, title: aiTitle } : c);
                  localStorage.setItem(existingKey, JSON.stringify(updated));
                } catch (e) {}
              }
            }
          } else {
            const existingKey = getConversationsKey(convId);
            const existing = existingKey ? localStorage.getItem(existingKey) : null;
            if (existing) {
              try {
                const list = JSON.parse(existing) as Conversation[];
                const updated = list.map(c => c.id === convId ? { ...c, title: aiTitle } : c);
                localStorage.setItem(existingKey, JSON.stringify(updated));
              } catch (e) {}
            }
          }
          onRefreshConversations();
        }
      }
      console.log('[Vibranium Title Perf]', {
        convId,
        status: res.status,
        totalMs: Math.round((performance.now() - titleStartPerf) * 100) / 100
      });
    } catch (e) {
      console.warn("AI title generation fallback to smart title:", e);
    }
  };

  // Prepare conversation synchronously and persist to Firestore/localStorage in background
  const prepareNewConversation = (firstMessageText: string): { chatId: string; commitPromise: Promise<string> } => {
    const smartTitle = stripMarkdown(generateSmartTitle(firstMessageText));
    const initialSnippet = stripMarkdown(firstMessageText).substring(0, 200);

    if (currentUser) {
      const convRef = doc(collection(db, 'users', currentUser.uid, 'conversations'));
      const preGeneratedId = convRef.id;
      newlyCreatedChatIdsRef.current.add(preGeneratedId);

      const commitPromise = setDoc(convRef, {
        title: smartTitle,
        userId: currentUser.uid,
        lastMessageSnippet: initialSnippet,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      })
        .then(() => preGeneratedId)
        .catch((firestoreErr: any) => {
          console.error("Firestore prepareNewConversation error, falling back to local storage:", firestoreErr);
          const fallbackId = 'local_' + Date.now().toString();
          newlyCreatedChatIdsRef.current.add(fallbackId);
          const newConv: Conversation = {
            id: fallbackId,
            title: smartTitle,
            userId: currentUser.uid,
            lastMessageSnippet: initialSnippet,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
          const existingKey = getConversationsKey(fallbackId);
          const existing = existingKey ? localStorage.getItem(existingKey) : null;
          const list = existing ? JSON.parse(existing) : [];
          list.unshift(newConv);
          if (existingKey) {
            localStorage.setItem(existingKey, JSON.stringify(list));
          }
          onRefreshConversations();
          return fallbackId;
        });

      return { chatId: preGeneratedId, commitPromise };
    }

    const guestConvId = 'conv_' + Date.now().toString();
    newlyCreatedChatIdsRef.current.add(guestConvId);
    const newConv: Conversation = {
      id: guestConvId,
      title: smartTitle,
      userId: 'guest',
      lastMessageSnippet: initialSnippet,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    const existingKey = getConversationsKey(guestConvId);
    const existing = existingKey ? localStorage.getItem(existingKey) : null;
    const list = existing ? JSON.parse(existing) : [];
    list.unshift(newConv);
    if (existingKey) {
      localStorage.setItem(existingKey, JSON.stringify(list));
    }
    onRefreshConversations();
    return { chatId: guestConvId, commitPromise: Promise.resolve(guestConvId) };
  };

  const sanitizeFirestoreData = (data: any): any => {
    if (data === undefined) return null;
    if (data === null) return null;
    if (data instanceof Date) return data;
    if (typeof data === 'object') {
      // Preserve Firestore FieldValue (e.g. serverTimestamp), Timestamp objects, and objects with toMillis/isEqual
      if (
        data.constructor?.name === 'FieldValue' || 
        data.constructor?.name === 'Timestamp' ||
        typeof data.toMillis === 'function' ||
        typeof data.isEqual === 'function' ||
        (data._methodName && typeof data._methodName === 'string')
      ) {
        return data;
      }
      if (Array.isArray(data)) {
        return data.map(sanitizeFirestoreData);
      }
      const clean: any = {};
      for (const [key, val] of Object.entries(data)) {
        if (val !== undefined) {
          clean[key] = sanitizeFirestoreData(val);
        }
      }
      return clean;
    }
    return data;
  };

  // Add message helper
  const addMessageToDatabase = async (
    convId: string, 
    role: 'user' | 'assistant', 
    content: string, 
    modelUsed?: string, 
    sources?: { uri: string; title: string }[],
    file?: { name: string; mimeType: string; base64?: string },
    isImage?: boolean,
    imageUrl?: string,
    clientMsgId?: string
  ) => {
    const rawMsgData = {
      role,
      content,
      timestamp: currentUser ? serverTimestamp() : new Date().toISOString(),
      modelUsed: modelUsed || '',
      ...(clientMsgId ? { clientMsgId } : {}),
      ...(sources ? { sources } : {}),
      ...(file ? { file } : {}),
      ...(isImage !== undefined ? { isImage } : {}),
      ...(imageUrl ? { imageUrl } : {})
    };

    const msgData = sanitizeFirestoreData(rawMsgData);
    if (currentUser) {
      msgData.timestamp = serverTimestamp();
    }

    const snippetText = stripMarkdown(content).substring(0, 300);

    const resolvePendingForClientId = () => {
      if (clientMsgId && pendingOptimisticRef.current[convId]) {
        pendingOptimisticRef.current[convId] = pendingOptimisticRef.current[convId].filter(
          (m) => m.clientMsgId !== clientMsgId && m.id !== clientMsgId
        );
      }
    };

    if (currentUser && !convId.startsWith('local_')) {
      try {
        await addDoc(collection(db, 'users', currentUser.uid, 'conversations', convId, 'messages'), msgData);
        try {
          await updateDoc(doc(db, 'users', currentUser.uid, 'conversations', convId), {
            lastMessageSnippet: snippetText,
            updatedAt: serverTimestamp()
          });
        } catch (err) {
          // ignore update snippet error
        }
      } catch (firestoreErr: any) {
        console.error("Firestore addMessageToDatabase error, falling back to localStorage:", firestoreErr);
        // Fallback: save to localStorage
        const localMsgKey = `vibranium_msg_${convId}`;
        const existing = localStorage.getItem(localMsgKey);
        const list = existing ? JSON.parse(existing) : [];
        const localMsgData = { ...msgData, timestamp: new Date().toISOString() };
        list.push({ id: clientMsgId || ('msg_' + Date.now().toString()), ...localMsgData });
        list.sort((a: Message, b: Message) => getMessageTime(a) - getMessageTime(b));

        // Update guest conversation snippet
        const existingKey = getConversationsKey(convId);
        const existingConvs = existingKey ? localStorage.getItem(existingKey) : null;
        if (existingConvs) {
          try {
            const convList = JSON.parse(existingConvs) as Conversation[];
            const updated = convList.map(c => c.id === convId ? { ...c, lastMessageSnippet: snippetText, updatedAt: new Date().toISOString() } : c);
            if (existingKey) {
              localStorage.setItem(existingKey, JSON.stringify(updated));
            }
          } catch (e) {
            // ignore
          }
        }

        resolvePendingForClientId();
        try {
          localStorage.setItem(localMsgKey, JSON.stringify(list));
          setMessages(mergePendingOptimistic(convId, list));
        } catch (e: any) {
          console.warn("localStorage quota exceeded:", e);
        }
      }
    } else {
      const localMsgKey = `vibranium_msg_${convId}`;
      const existing = localStorage.getItem(localMsgKey);
      const list = existing ? JSON.parse(existing) : [];
      list.push({ id: clientMsgId || ('msg_' + Date.now().toString()), ...msgData });
      list.sort((a: Message, b: Message) => getMessageTime(a) - getMessageTime(b));

      // Update guest conversation snippet
      const existingKey = getConversationsKey(convId);
      const existingConvs = existingKey ? localStorage.getItem(existingKey) : null;
      if (existingConvs) {
        try {
          const convList = JSON.parse(existingConvs) as Conversation[];
          const updated = convList.map(c => c.id === convId ? { ...c, lastMessageSnippet: snippetText, updatedAt: new Date().toISOString() } : c);
          if (existingKey) {
            localStorage.setItem(existingKey, JSON.stringify(updated));
          }
        } catch (e) {
          // ignore
        }
      }
      
      resolvePendingForClientId();
      try {
        localStorage.setItem(localMsgKey, JSON.stringify(list));
        setMessages(mergePendingOptimistic(convId, list));
      } catch (e: any) {
        console.warn("localStorage quota exceeded, sanitizing base64 data to fit:", e);
        
        // Let's strip base64 content from all messages in this conversation to save space
        const cleanedList = list.map((msg: any) => {
          if (msg.file && msg.file.base64) {
            const { base64, ...restFile } = msg.file;
            return {
              ...msg,
              file: {
                ...restFile,
                isPlaceholder: true,
                message: "Image/file content removed from history to free up local storage space."
              }
            };
          }
          return msg;
        });

        try {
          localStorage.setItem(localMsgKey, JSON.stringify(cleanedList));
          setMessages(mergePendingOptimistic(convId, cleanedList));
        } catch (innerErr) {
          console.warn("Still failing to save, dropping oldest messages:", innerErr);
          let truncatedList = [...cleanedList];
          let success = false;
          while (truncatedList.length > 2 && !success) {
            truncatedList.shift();
            try {
              localStorage.setItem(localMsgKey, JSON.stringify(truncatedList));
              setMessages(mergePendingOptimistic(convId, truncatedList));
              success = true;
            } catch (deepErr) {
              // continue trying
            }
          }
          if (!success) {
            console.error("Could not save any messages to localStorage:", innerErr);
            setMessages(mergePendingOptimistic(convId, list));
          }
        }
      }
    }
  };

  // Submit Text Query
  const handleSendMessage = async (textToSend = input) => {
    if (!textToSend.trim()) return;
    const roundPerf = (ms: number) => Math.round(ms * 100) / 100;
    const submittedAtIso = new Date().toISOString();
    const submittedPerf = performance.now();
    let locationLookupMs = 0;
    let conversationCreateMs = 0;
    let userDbWriteMs = 0;
    let preRequestMs = 0;
    let backendResponseMs = 0;
    let jsonParseMs = 0;
    let assistantDbWriteMs = 0;
    let resolvedModelUsed: string | null = null;
    let outcome: 'success' | 'quota_fallback' | 'error' | 'aborted' = 'error';

    setError('');

    // Reset voice states on message submission
    setIsListening(false);
    setIsVoicePaused(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
    }

    const fileToUpload = attachedFile;
    setAttachedFile(null);
    setInput('');

    const userFilePayload = fileToUpload 
      ? { 
          name: fileToUpload.name, 
          mimeType: fileToUpload.type || 'text/plain',
          ...(fileToUpload.base64 ? { base64: fileToUpload.base64 } : {})
        }
      : undefined;

    const priorMessages = messages;
    const isNewChat = !currentChatId;
    let chatId = currentChatId;
    let activeChatId = chatId;
    let convCommitPromise: Promise<string>;
    if (!chatId) {
      const convStart = performance.now();
      const prepared = prepareNewConversation(textToSend);
      chatId = prepared.chatId;
      activeChatId = chatId;
      convCommitPromise = prepared.commitPromise.then((effectiveId) => {
        conversationCreateMs = roundPerf(performance.now() - convStart);
        if (effectiveId !== chatId) {
          activeChatId = effectiveId;
          if (pendingOptimisticRef.current[chatId]) {
            pendingOptimisticRef.current[effectiveId] = [
              ...(pendingOptimisticRef.current[effectiveId] || []),
              ...pendingOptimisticRef.current[chatId],
            ];
            delete pendingOptimisticRef.current[chatId];
          }
          setCurrentChatId(effectiveId);
        }
        return effectiveId;
      });
      setCurrentChatId(chatId);
    } else {
      convCommitPromise = Promise.resolve(chatId);
    }

    // Optimistically render user prompt and loading indicator immediately (0ms)
    const userClientMsgId = `cmsg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const optimisticUserMsg: Message & { clientMsgId?: string } = {
      id: userClientMsgId,
      clientMsgId: userClientMsgId,
      role: 'user',
      content: textToSend,
      timestamp: new Date().toISOString(),
      ...(userFilePayload ? { file: userFilePayload } : {}),
    };
    pendingOptimisticRef.current[activeChatId] = [
      ...(pendingOptimisticRef.current[activeChatId] || []),
      optimisticUserMsg,
    ];
    setMessages((prev) => [...prev, optimisticUserMsg]);
    setLoadingResponse(true);

    // Persist user message in background without blocking /api/chat
    const userDbStart = performance.now();
    const userDbPromise = convCommitPromise
      .then(async (effectiveChatId) => {
        await addMessageToDatabase(
          effectiveChatId,
          'user',
          textToSend,
          undefined,
          undefined,
          userFilePayload,
          undefined,
          undefined,
          userClientMsgId
        );
        userDbWriteMs = roundPerf(performance.now() - userDbStart);
        return effectiveChatId;
      })
      .catch((err) => {
        console.warn('Background user message save failed:', err);
        return activeChatId;
      });

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      let activeLocation = locationContext;
      const isWeatherQuery = textToSend.toLowerCase().includes("weather") || 
                             textToSend.toLowerCase().includes("temperature") || 
                             textToSend.toLowerCase().includes("climate");
      if (isWeatherQuery && !activeLocation) {
        const locStart = performance.now();
        activeLocation = await Promise.race([
          fetchLocationAndWeather(),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
        ]);
        locationLookupMs = roundPerf(performance.now() - locStart);
      }

      // Query server proxy Gemini endpoint
      let finalGeminiPrompt = textToSend;
      // Only append text content if the file is a text file (no base64)
      if (fileToUpload && !fileToUpload.base64) {
        finalGeminiPrompt = `[Attached File: ${fileToUpload.name}]\nFile Contents:\n${fileToUpload.content}\n\nUser Prompt: ${textToSend}`;
      }

      const currentMessages = [...priorMessages, { 
        id: userClientMsgId, 
        role: 'user' as const, 
        content: finalGeminiPrompt, 
        timestamp: new Date(),
        file: userFilePayload
      }];
      
      let response;
      let fetchErrorMsg = '';
      const fetchStartPerf = performance.now();
      preRequestMs = roundPerf(fetchStartPerf - submittedPerf);

      try {
        response = await safeApiFetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            messages: currentMessages.map(m => ({ role: m.role, content: m.content, file: m.file })),
            systemInstruction: "You are Vibranium AI, a premium and helpful AI chatbot created by Debraj Pal. Your tone is highly professional, intelligent, concise, and sleek. You can reply in both paragraphs and detailed bullet points or numbered lists, choosing whichever format is most natural and effective for the user's prompt (just like standard Gemini or Claude). Use markdown formatting (such as double asterisks ** for bolding key headings, bullet lists, etc.) to structure your response beautifully.",
            modelId: selectedModelId,
            webSearchEnabled,
            deepResearchEnabled,
            thinkingModeEnabled,
            imageModeEnabled,
            mapsGroundingEnabled,
            locationContext: activeLocation,
            clientTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            clientLocalDateString: new Date().toLocaleString(),
            clientFormattedDate: new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
            clientFormattedTime: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'short' })
          })
        });
        backendResponseMs = roundPerf(performance.now() - fetchStartPerf);
        
        if (!response.ok) {
          try {
            const errData = await response.json();
            fetchErrorMsg = errData.error || `Server returned error status ${response.status}`;
          } catch {
            fetchErrorMsg = `Server returned status ${response.status}`;
          }
        }
      } catch (fetchErr: any) {
        backendResponseMs = roundPerf(performance.now() - fetchStartPerf);
        if (fetchErr.name === 'AbortError' || (fetchErr.message && fetchErr.message.toLowerCase().includes('aborted'))) {
          // User deliberately clicked Stop button
          outcome = 'aborted';
          return;
        }
        console.error("Gemini fetch failed:", fetchErr);
        fetchErrorMsg = fetchErr.message || "Failed to connect to backend service.";
      }

      if (fetchErrorMsg) {
        console.warn(`Gemini API failed: ${fetchErrorMsg}`);
        
        const lowerErr = fetchErrorMsg.toLowerCase();
        const isQuotaError = 
          lowerErr.includes('quota') || 
          lowerErr.includes('429') || 
          lowerErr.includes('exhausted') || 
          lowerErr.includes('rate') || 
          lowerErr.includes('limit') ||
          lowerErr.includes('resource_exhausted');

        if (isQuotaError) {
          const quotaMessage = `⚡ **Google Gemini Quota Limit Reached**

The Google Gemini API rate limit or quota has temporarily been reached (\`RESOURCE_EXHAUSTED\`).

---

🤖 *Vibranium AI Offline Assistant Response:*

${generateSmartOfflineFallback(textToSend)}`;

          const quotaClientMsgId = `cmsg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          const optimisticQuotaMsg: Message & { clientMsgId?: string } = {
            id: quotaClientMsgId,
            clientMsgId: quotaClientMsgId,
            role: 'assistant',
            content: quotaMessage,
            modelUsed: 'vibranium-standby-fallback',
            timestamp: new Date().toISOString(),
          };
          pendingOptimisticRef.current[activeChatId] = [
            ...(pendingOptimisticRef.current[activeChatId] || []),
            optimisticQuotaMsg,
          ];
          setMessages((prev) => [...prev, optimisticQuotaMsg]);
          resolvedModelUsed = 'vibranium-standby-fallback';
          outcome = 'quota_fallback';
          triggerTTSIfNeeded(quotaMessage);
          setError('');

          const quotaSaveStart = performance.now();
          userDbPromise
            .then(async (effectiveChatId) => {
              await addMessageToDatabase(
                effectiveChatId,
                'assistant',
                quotaMessage,
                'vibranium-standby-fallback',
                undefined,
                undefined,
                undefined,
                undefined,
                quotaClientMsgId
              );
              assistantDbWriteMs = roundPerf(performance.now() - quotaSaveStart);
              if (isNewChat) {
                generateAiTitleAsync(effectiveChatId, textToSend);
              }
            })
            .catch((err) => {
              console.warn('Background quota fallback message save failed:', err);
            });
        } else {
          outcome = 'error';
          setError(`Gemini API Error: ${fetchErrorMsg}`);
          showToast("Gemini API Error occurred");
        }
      } else if (response) {
        let data: any = null;
        const parseStartPerf = performance.now();
        try {
          const contentType = response.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            data = await response.json();
          } else {
            const rawText = await response.text();
            if (rawText.trim().startsWith('<') || rawText.includes('<!doctype')) {
              throw new Error('Backend returned an unexpected HTML page instead of JSON. Please try again.');
            }
            data = JSON.parse(rawText);
          }
          jsonParseMs = roundPerf(performance.now() - parseStartPerf);
        } catch (parseErr: any) {
          jsonParseMs = roundPerf(performance.now() - parseStartPerf);
          console.error("API response parsing failed:", parseErr);
          const rawErr = parseErr.message || '';
          const cleanMsg = rawErr.includes('Unexpected token') || rawErr.includes('<!doctype')
            ? 'Backend returned an unexpected response. Please try sending your query again.'
            : rawErr;
          throw new Error(cleanMsg);
        }

        const responseText = data?.content || 'An error occurred during response formulation.';
        resolvedModelUsed = data?.modelUsed || 'gemini-4-hydrogen';

        // Display assistant reply immediately without waiting for Firestore write
        const assistantClientMsgId = `cmsg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const optimisticAssistantMsg: Message & { clientMsgId?: string } = {
          id: assistantClientMsgId,
          clientMsgId: assistantClientMsgId,
          role: 'assistant',
          content: responseText,
          modelUsed: resolvedModelUsed || 'gemini-4-hydrogen',
          sources: data?.sources || [],
          isImage: data?.isImage,
          imageUrl: data?.imageUrl,
          timestamp: new Date().toISOString(),
        };
        pendingOptimisticRef.current[activeChatId] = [
          ...(pendingOptimisticRef.current[activeChatId] || []),
          optimisticAssistantMsg,
        ];
        setMessages((prev) => [...prev, optimisticAssistantMsg]);
        outcome = 'success';
        triggerTTSIfNeeded(responseText);

        // Persist assistant message in background after user message write, then generate AI title
        const assistantSaveStart = performance.now();
        userDbPromise
          .then(async (effectiveChatId) => {
            await addMessageToDatabase(
              effectiveChatId,
              'assistant',
              responseText,
              resolvedModelUsed || 'gemini-4-hydrogen',
              data?.sources || [],
              undefined,
              data?.isImage,
              data?.imageUrl,
              assistantClientMsgId
            );
            assistantDbWriteMs = roundPerf(performance.now() - assistantSaveStart);
            if (isNewChat) {
              generateAiTitleAsync(effectiveChatId, textToSend);
            }
          })
          .catch((err) => {
            console.warn('Background assistant message save failed:', err);
          });
      }
    } catch (err: any) {
      if (err.name === 'AbortError' || (err.message && err.message.toLowerCase().includes('aborted'))) {
        outcome = 'aborted';
        return;
      }
      outcome = 'error';
      console.error(err);
      let errText = err.message || 'An error occurred during communication.';
      if (errText.includes('<!doctype') || errText.includes("Unexpected token '<'")) {
        errText = 'Server communication error: Backend returned an HTML page. Please try again.';
      }
      setError(errText);
    } finally {
      abortControllerRef.current = null;
      setLoadingResponse(false);
      const emitClientPerfLog = () => {
        const displayedAtIso = new Date().toISOString();
        const totalUntilDisplayedMs = roundPerf(performance.now() - submittedPerf);
        console.log('[Vibranium Chat Perf]', {
          outcome,
          selectedModelId,
          modelUsed: resolvedModelUsed,
          historyMessageCount: priorMessages.length + 1,
          hasAttachedFile: !!fileToUpload,
          submittedAtIso,
          displayedAtIso,
          preRequestMs,
          locationLookupMs,
          conversationCreateMs,
          userDbWriteMs,
          backendResponseMs,
          jsonParseMs,
          assistantDbWriteMs,
          totalUntilDisplayedMs,
        });
      };
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => window.requestAnimationFrame(emitClientPerfLog));
      } else {
        emitClientPerfLog();
      }
    }
  };

  // Markdown Stripper for Text-To-Speech (removes #, *, _, `, ~, links, etc.)
  const stripMarkdownForTTS = (markdown: string): string => {
    if (!markdown) return '';
    let text = markdown;
    text = text.replace(/```[\s\S]*?```/g, ' Code snippet omitted. ');
    text = text.replace(/`([^`]+)`/g, '$1');
    text = text.replace(/!\[([^\]]*)\]\([^)]+\)/g, '');
    text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    text = text.replace(/^#{1,6}\s+/gm, '');
    text = text.replace(/#/g, '');
    text = text.replace(/(\*\*|__|\*|_|~~)/g, '');
    text = text.replace(/^\s*>\s+/gm, '');
    text = text.replace(/^\s*[-*+]\s+/gm, '');
    text = text.replace(/^\s*[-*_]{3,}\s*$/gm, '');
    text = text.replace(/\|/g, ' ');
    text = text.replace(/\$\$[\s\S]*?\$\$/g, ' mathematical equation. ');
    text = text.replace(/\\+\[[\s\S]*?\\+\]/g, ' mathematical equation. ');
    text = text.replace(/\\+\(([\s\S]*?)\\+\)/g, '$1');
    text = text.replace(/\$([^\$]+)\$/g, '$1');
    text = text.replace(/\s+/g, ' ').trim();
    return text;
  };

  // Text to Speech Synthesizer
  const triggerTTSIfNeeded = (text: string, isManualClick = false, msgId?: string) => {
    if (!('speechSynthesis' in window)) {
      if (isManualClick) showToast("Speech synthesis is not supported on your browser.");
      return;
    }

    // Toggle off if currently speaking this exact message
    if (msgId && speakingMessageId === msgId && window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
      setSpeakingMessageId(null);
      return;
    }

    if (settings.accessibility.screenReader || isManualClick) {
      window.speechSynthesis.cancel();
      const cleanText = stripMarkdownForTTS(text);
      if (!cleanText) return;

      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = settings.accessibility.speechRate || 1;

      if (msgId) {
        setSpeakingMessageId(msgId);
      }

      utterance.onend = () => {
        setSpeakingMessageId(null);
      };
      utterance.onerror = () => {
        setSpeakingMessageId(null);
      };

      window.speechSynthesis.speak(utterance);
    }
  };

  const handleCopyMessage = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // In-line translation for chat bubble
  const handleTranslateBubble = async (messageId: string, content: string) => {
    try {
      const response = await safeApiFetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: content,
          targetLanguage: messageTargetLang
        })
      });

      if (response.ok) {
        const data = await response.json();
        setMessages(prev => prev.map(m => m.id === messageId ? { ...m, translatedContent: data.translatedText } : m));
        setTranslatingMessageId(null);
      } else {
        const errData = await response.json().catch(() => ({}));
        showToast(errData?.error || 'Translation backend returned an error.');
      }
    } catch (err: any) {
      console.error("Bubble translation failed:", err);
      showToast(err?.message || 'Translation failed.');
    }
  };

  // Normalizes mathematical delimiters across all models (supporting $, $$, \(...\), and \[...\])
  // while preserving fenced code blocks, inline code, GFM tables, and ordinary prose.
  const preprocessLaTeX = (rawContent: string): string => {
    if (!rawContent || typeof rawContent !== 'string') return rawContent || '';

    // Protect code blocks (fenced with ``` or ~~~) and inline code (`...`)
    // Support unclosed code blocks at the end of text for streaming safety
    const codeRegex = /(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`+[^`\n]+`+)/g;

    return rawContent.split(codeRegex).map((segment, index) => {
      // Code blocks and inline code are at odd indices in split, preserve verbatim
      if (index % 2 === 1) return segment;

      let text = segment;

      // 1. Display math: \\[ ... \\] or \[ ... \] (single or multiple backslashes)
      // A display math block cannot contain another unescaped \[
      text = text.replace(/\\+\[((?:(?!\\+\[)[\s\S])*?)\\+\]/g, (match, formula, offset, fullStr) => {
        const trimmed = formula.trim();
        if (!trimmed) return match;
        const lineStart = fullStr.lastIndexOf('\n', offset);
        const lineEnd = fullStr.indexOf('\n', offset + match.length);
        const surroundingLine = fullStr.slice(
          lineStart === -1 ? 0 : lineStart + 1,
          lineEnd === -1 ? fullStr.length : lineEnd
        );
        const isTableRow = surroundingLine.includes('|');

        if (isTableRow) {
          return `$$${trimmed}$$`;
        }
        return `\n\n$$\n${trimmed}\n$$\n\n`;
      });

      // 1.2 Loose bracketed math blocks (e.g. [ J_{\mathbf{F}}(x,y) = \begin{bmatrix} ... \end{bmatrix} )
      text = text.replace(
        /(?:^|\n)\s*\[\s*([^\n]+?=\s*\\begin\{(equation\*?|align\*?|aligned|gather\*?|matrix|pmatrix|bmatrix|vmatrix|cases)\}[\s\S]*?\\end\{\2\}[\s\S]*?)\s*\.?\s*\]?/g,
        (match, formula) => {
          const trimmed = formula.trim();
          if (!trimmed) return match;
          return `\n\n$$\n${trimmed}\n$$\n\n`;
        }
      );

      // 1.3 Loose bracketed math environments
      text = text.replace(
        /(?:^|\n)\s*\[\s*(\\begin\{(equation\*?|align\*?|aligned|gather\*?|matrix|pmatrix|bmatrix|vmatrix|cases)\}[\s\S]*?\\end\{\2\})\s*\.?\s*\]?/g,
        (match, formula) => {
          const trimmed = formula.trim();
          if (!trimmed) return match;
          return `\n\n$$\n${trimmed}\n$$\n\n`;
        }
      );

      // 2. Inline math: \\( ... \\) or \( ... \) (single or multiple backslashes)
      // Inline math cannot span blank lines and cannot contain another unescaped \(
      text = text.replace(/\\+\(((?:(?!\\+\()[\s\S])*?)\\+\)/g, (match, formula) => {
        if (!formula || formula.includes('\n\n')) return match;
        const trimmed = formula.trim();
        if (!trimmed) return match;
        return `$${trimmed}$`;
      });

      // 3. Unwrapped LaTeX display environments (equation, align, aligned, gather, pmatrix, etc.)
      text = text.replace(
        /\\begin\{(equation\*?|align\*?|aligned|gather\*?|matrix|pmatrix|bmatrix|vmatrix|cases)\}([\s\S]*?)\\end\{\1\}/g,
        (match, _env, _inner, offset, fullStr) => {
          const before = fullStr.slice(Math.max(0, offset - 4), offset);
          const after = fullStr.slice(offset + match.length, offset + match.length + 4);
          if (before.includes('$') || after.includes('$')) return match;
          return `\n\n$$\n${match.trim()}\n$$\n\n`;
        }
      );

      return text;
    }).join('');
  };

  // Custom helper to format assistant's message content dynamically using react-markdown
  const renderFormattedMessageContent = (content: string) => {
    const formattedContent = preprocessLaTeX(content);
    return (
      <div className="text-zinc-300 text-sm space-y-2 leading-relaxed min-w-0 max-w-full">
        <Markdown
          remarkPlugins={[remarkGfm, remarkMath]}
          rehypePlugins={[
            [rehypeKatex, { throwOnError: false, errorColor: '#f87171', strict: false }],
            [rehypeHighlight, { detect: false, ignoreMissing: true, plainText: ['text', 'txt', 'plaintext', 'plain'] }]
          ]}
          components={{
            p: ({ children }) => <p className="mb-2 last:mb-0 leading-relaxed text-zinc-300">{children}</p>,
            ul: ({ children }) => <ul className="list-disc pl-5 mb-2 space-y-1 text-zinc-300">{children}</ul>,
            ol: ({ children }) => <ol className="list-decimal pl-5 mb-2 space-y-1 text-zinc-300">{children}</ol>,
            li: ({ children }) => <li className="leading-relaxed">{children}</li>,
            strong: ({ children }) => <strong className="font-bold text-white">{children}</strong>,
            em: ({ children }) => <em className="italic text-zinc-200">{children}</em>,
            h1: ({ children }) => <h1 className="text-lg font-bold text-white mt-3 mb-1">{children}</h1>,
            h2: ({ children }) => <h2 className="text-md font-semibold text-white mt-3 mb-1">{children}</h2>,
            h3: ({ children }) => <h3 className="text-sm font-semibold text-white mt-2 mb-1">{children}</h3>,
            blockquote: ({ children }) => (
              <blockquote className="my-2.5 border-l-2 border-indigo-500/60 pl-3.5 py-0.5 text-zinc-400 italic">
                {children}
              </blockquote>
            ),
            hr: () => <hr className="my-4 border-zinc-800" />,
            a: ({ href, children }) => (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-indigo-400 hover:text-indigo-300 underline underline-offset-2 break-words"
              >
                {children}
              </a>
            ),
            code: MarkdownCode,
            pre: MarkdownCodeBlock,
            table: ({ children }) => (
              <div className="my-3 w-full max-w-full overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-950/60 shadow-sm">
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  {children}
                </table>
              </div>
            ),
            thead: ({ children }) => (
              <thead className="bg-zinc-950 border-b border-zinc-800 text-zinc-100">
                {children}
              </thead>
            ),
            tbody: ({ children }) => (
              <tbody className="divide-y divide-zinc-800/80 bg-zinc-900/40 [&>tr]:hover:bg-zinc-800/50">
                {children}
              </tbody>
            ),
            tr: ({ children }) => (
              <tr className="transition-colors">
                {children}
              </tr>
            ),
            th: ({ children, style }) => (
              <th
                style={style}
                className="px-3.5 py-2.5 font-semibold text-white whitespace-nowrap border-r border-zinc-800/70 last:border-r-0"
              >
                {children}
              </th>
            ),
            td: ({ children, style }) => (
              <td
                style={style}
                className="px-3.5 py-2.5 text-zinc-300 align-top border-r border-zinc-800/60 last:border-r-0 leading-relaxed min-w-[96px] break-words"
              >
                {children}
              </td>
            ),
            img: ({ src, alt }) => (
              <span 
                className="block my-3 max-w-lg rounded-xl overflow-hidden border border-zinc-800 bg-zinc-950/40 p-1 cursor-pointer group hover:border-zinc-700/80 transition-colors"
                onClick={() => src && setLightboxImage({ src, alt: alt || "Generated Image" })}
              >
                <img
                  src={src}
                  alt={alt || "Generated Image"}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[450px] object-contain rounded-lg hover:scale-[1.01] transition-transform duration-200 cursor-zoom-in shadow-xl group-hover:opacity-95"
                />
              </span>
            )
          }}
        >
          {formattedContent}
        </Markdown>
      </div>
    );
  };

  const selectedModelObj = TOP_AI_MODELS.find(m => m.id === selectedModelId) || TOP_AI_MODELS[0];

  const renderModelSelectorDropdown = (position: 'up' | 'down' = 'up') => {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setIsModelDropdownOpen(!isModelDropdownOpen)}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs text-slate-800 dark:bg-zinc-800/80 dark:hover:bg-zinc-800 dark:border-zinc-700/60 dark:text-zinc-300 font-medium transition-all cursor-pointer shadow-sm"
          title="Select AI Model"
        >
          <Cpu className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400 shrink-0" />
          <span className="truncate max-w-[110px] sm:max-w-[150px]">{selectedModelObj.name}</span>
          <ChevronDown className="h-3 w-3 text-slate-500 dark:text-zinc-400 shrink-0" />
        </button>

        {isModelDropdownOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => {
                setIsModelDropdownOpen(false);
                setHoveredModelId(null);
              }}
            />
            <div 
              id="model-dropdown-container"
              className={`absolute right-0 ${
                position === 'down' ? 'top-full mt-2' : 'bottom-full mb-2'
              } w-64 rounded-xl bg-white dark:bg-[#18191c] border border-slate-200 dark:border-zinc-800 shadow-2xl z-40 p-1.5 text-xs text-slate-800 dark:text-zinc-200`}
            >
              <div className="px-2.5 py-1.5 border-b border-slate-200 dark:border-zinc-800 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                <span>Select AI Model</span>
              </div>
              <div 
                id="model-dropdown-scroll-list"
                onScroll={() => hoveredModelId && updatePopoverPosition(hoveredModelId)}
                className="py-1 max-h-[212px] overflow-y-auto space-y-0.5 pr-1 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-slate-300 dark:[&::-webkit-scrollbar-thumb]:bg-[#2c2e4e] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-track]:bg-transparent"
              >
                {TOP_AI_MODELS.map((model) => {
                  const isLocked = !model.isFree && (
                    userPlan === 'free' || (userPlan === 'pro' && model.tag === 'Max')
                  );
                  const isSelected = selectedModelId === model.id;
                  return (
                    <button
                      key={model.id}
                      id={`model-item-${model.id}`}
                      type="button"
                      onMouseEnter={() => handleModelMouseEnter(model.id)}
                      onMouseLeave={handleModelMouseLeave}
                      onClick={() => {
                        if (model.isFree) {
                          setSelectedModelId(model.id);
                          setIsModelDropdownOpen(false);
                          setHoveredModelId(null);
                        } else if (!currentUser) {
                          setIsModelDropdownOpen(false);
                          setHoveredModelId(null);
                          onOpenAuth?.();
                        } else if (isLocked) {
                          setIsModelDropdownOpen(false);
                          setHoveredModelId(null);
                          onOpenUpgrade?.();
                        } else {
                          setSelectedModelId(model.id);
                          setIsModelDropdownOpen(false);
                          setHoveredModelId(null);
                        }
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-600/20 text-indigo-700 dark:text-white font-medium border border-indigo-200 dark:border-indigo-500/30'
                          : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800/70 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="truncate">{model.name}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`text-[10px] px-1.5 py-0.2 rounded font-semibold ${
                          model.isFree 
                            ? 'bg-slate-100 text-slate-600 border border-slate-200 dark:bg-zinc-800 dark:text-zinc-400 dark:border-transparent' 
                            : model.tag === 'Max'
                            ? 'bg-purple-50 text-purple-700 border border-purple-200 dark:bg-[#18191c] dark:text-purple-300 dark:border-purple-800/40'
                            : 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950 dark:text-indigo-400 dark:border-indigo-800/50'
                        }`}>
                          {model.tag}
                        </span>
                        {isLocked && <Zap className="h-3 w-3 text-amber-500 dark:text-amber-400" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Hover Popover Card beside Model Dropdown */}
              {(() => {
                if (!hoveredModelId) return null;
                const hoveredModel = TOP_AI_MODELS.find(m => m.id === hoveredModelId);
                if (hoveredModel?.isFree) return null;
                const isHoveredLocked = hoveredModel && !hoveredModel.isFree && (
                  userPlan === 'free' || (userPlan === 'pro' && hoveredModel.tag === 'Max')
                );

                const shouldShowPopover = hoveredModel && !hoveredModel.isFree && (!currentUser || isHoveredLocked);
                if (!shouldShowPopover) return null;

                return (
                  <div 
                    id="model-hover-upgrade-popover-wrapper"
                    className="absolute left-full pl-2.5 z-50 transition-all duration-150 ease-out animate-in fade-in duration-150"
                    style={{ top: `${popoverTop}px` }}
                    onMouseEnter={handlePopoverMouseEnter}
                    onMouseLeave={handlePopoverMouseLeave}
                  >
                    <div 
                      id="model-hover-upgrade-popover"
                      className="w-64 rounded-2xl bg-white dark:bg-[#18191c] border border-slate-200 dark:border-zinc-800 shadow-2xl p-4 text-left"
                    >
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-1.5 leading-snug">
                        {!currentUser 
                          ? 'Access the top AI models'
                          : hoveredModel?.tag === 'Max'
                          ? 'Access Max tier models'
                          : 'Access Pro AI models'}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-zinc-400 mb-4 leading-relaxed">
                        {!currentUser 
                          ? 'Access the latest AI models from OpenAI, Anthropic (Claude) and more'
                          : hoveredModel?.tag === 'Max'
                          ? 'Upgrade to Max plan to access ultra-capable models like GPT-5.6 Sol, Claude Opus 5, and Nemotron 3 Ultra'
                          : 'Upgrade plan to access the latest AI models from OpenAI, Anthropic (Claude) and more'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setIsModelDropdownOpen(false);
                          setHoveredModelId(null);
                          if (!currentUser) {
                            onOpenAuth?.();
                          } else {
                            onOpenUpgrade?.();
                          }
                        }}
                        className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition-all shadow-[0_0_20px_rgba(99,102,241,0.6)] border border-indigo-400/40 active:scale-[0.98] cursor-pointer"
                      >
                        {!currentUser ? 'Sign in' : 'Upgrade plan'}
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col bg-[#0d0d0d] text-gray-200 overflow-hidden relative">
      
      {/* Header / Context Bar */}
      <header className="h-14 border-b border-zinc-800 flex items-center justify-between px-3 md:px-6 bg-[#0a0a0a] shrink-0 z-20 safe-pt">
        <div className="flex items-center gap-2 md:gap-3">
          {/* Hamburger Menu for Mobile/Tablet */}
          {!isSidebarOpen && setIsSidebarOpen && (
            <button
              id="mobile-chat-sidebar-toggle"
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="md:hidden p-2 rounded-xl hover:bg-zinc-850 text-zinc-400 hover:text-white transition-colors cursor-pointer touch-target flex items-center justify-center"
              title="Open Sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse"></div>
            <span className="text-xs font-mono text-zinc-400 uppercase tracking-widest font-bold truncate max-w-[120px] sm:max-w-none">Vibranium AI</span>
          </div>
        </div>

        {/* Top Header Actions: Subscription Upgrade Button (Only shown when signed in) */}
        <div className="flex items-center gap-2 sm:gap-3">
          {currentUser && (
            <button
              id="chat-header-upgrade-btn"
              onClick={onOpenUpgrade}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-600 hover:from-indigo-500 hover:via-purple-500 hover:to-indigo-500 border border-indigo-400/50 text-white shadow-md shadow-indigo-500/25 text-xs font-bold transition-all cursor-pointer hover:scale-[1.02] active:scale-95"
              title="Subscription Plan"
            >
              <Sparkles className="h-3.5 w-3.5 text-white shrink-0 drop-shadow-[0_0_6px_rgba(255,255,255,0.8)]" />
              <span className="capitalize text-white font-bold tracking-wide">{userPlan} Plan</span>
              {userPlan === 'free' && (
                <span className="bg-white/20 text-white text-[9px] px-1.5 py-0.5 rounded-full font-extrabold uppercase ml-0.5 backdrop-blur-xs">
                  Upgrade
                </span>
              )}
            </button>
          )}
        </div>
      </header>

      {messages.length === 0 ? (
        /* Empty Welcome Dashboard - Replicating screenshot exactly! */
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center select-none overflow-y-auto z-10">
          <div className="max-w-xl space-y-8">
            
            {/* Title Headings */}
            <div className="space-y-3 pt-8 md:pt-12">
              <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-white">
                Vibranium AI
              </h1>
              <p className="text-sm md:text-md text-gray-400 font-medium">
                Your personal AI assistant, built by Debraj Pal.
              </p>
            </div>

            {/* Quick Suggestions Cards (News, Weather, Joke) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-lg mx-auto pt-4">
              <button
                id="suggestion-news-btn"
                onClick={() => {
                  setActiveModule('news');
                }}
                className="flex items-center gap-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 p-3.5 text-xs text-zinc-300 font-semibold text-left transition-all hover:scale-[1.01] active:scale-98"
              >
                <Globe className="h-4.5 w-4.5 text-indigo-400" />
                <span>Tell me news</span>
              </button>

              <button
                id="suggestion-weather-btn"
                onClick={() => {
                  handleSendMessage("Give me the current weather report.");
                }}
                className="flex items-center gap-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 p-3.5 text-xs text-zinc-300 font-semibold text-left transition-all hover:scale-[1.01] active:scale-98"
              >
                <CloudSun className="h-4.5 w-4.5 text-indigo-400" />
                <span>Weather</span>
              </button>

              <button
                id="suggestion-joke-btn"
                onClick={() => {
                  handleSendMessage("Tell me a funny joke.");
                }}
                className="flex items-center gap-2.5 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 p-3.5 text-xs text-zinc-300 font-semibold text-left transition-all hover:scale-[1.01] active:scale-98"
              >
                <Smile className="h-4.5 w-4.5 text-indigo-400" />
                <span>Tell a joke</span>
              </button>
            </div>

            {/* Guest warning banner if database syncing is offline */}
            {!currentUser ? (
              <div className="flex flex-col items-center gap-3 mx-auto mb-12">
                <div className="inline-flex items-center gap-2 rounded-md bg-zinc-900 border border-zinc-800 px-3.5 py-2 text-[11px] text-zinc-400">
                  <Lock className="h-3.5 w-3.5 text-indigo-400" />
                  <span>Conversations are running in guest local mode. Connect account to sync cloud logs securely.</span>
                </div>
                <p className="text-[10.5px] text-zinc-600 tracking-widest uppercase font-mono mt-1">
                  &copy; 2026 Debraj Pal. All Rights Reserved
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 mx-auto mb-12">
                <p className="text-[10.5px] text-zinc-600 tracking-widest uppercase font-mono">
                  &copy; 2026 Debraj Pal. All Rights Reserved
                </p>
              </div>
            )}

          </div>
        </div>
      ) : (
        /* Conversation Feed */
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 z-10">
          {messages.map((m) => (
            <div 
              key={m.id} 
              className={`flex flex-col max-w-3xl ${
                m.role === 'user' ? 'ml-auto items-end' : 'mr-auto items-start'
              }`}
            >
              {/* Message bubble */}
              <div 
                className={`rounded-2xl px-4.5 py-3 text-sm leading-relaxed max-w-full min-w-0 select-text shadow-sm ${
                  m.role === 'user'
                    ? 'bg-zinc-800 text-white font-medium rounded-tr-none'
                    : 'bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-tl-none'
                }`}
              >
                {/* Text Content */}
                {m.role === 'user' ? (
                  <div className="flex flex-col gap-2">
                    {m.file && m.file.mimeType && m.file.mimeType.startsWith('image/') && m.file.base64 && (
                      <div 
                        className="max-w-xs rounded overflow-hidden border border-zinc-750 bg-zinc-950 cursor-pointer group hover:brightness-110 transition-all duration-200"
                        onClick={() => setLightboxImage({
                          src: `data:${m.file!.mimeType};base64,${m.file!.base64}`,
                          alt: m.file!.name
                        })}
                      >
                        <img
                          src={`data:${m.file.mimeType};base64,${m.file.base64}`}
                          alt={m.file.name}
                          referrerPolicy="no-referrer"
                          className="max-h-48 object-contain cursor-zoom-in"
                        />
                      </div>
                    )}
                    {m.file && m.file.mimeType && !m.file.mimeType.startsWith('image/') && (
                      <div className="flex items-center gap-2 p-2 rounded bg-zinc-950 text-xs text-zinc-300 border border-zinc-850">
                        <Paperclip className="h-3.5 w-3.5 text-zinc-400" />
                        <span className="truncate max-w-[200px]">{m.file.name}</span>
                      </div>
                    )}
                    <span className="whitespace-pre-wrap">{m.content}</span>
                  </div>
                ) : (
                  <div className="space-y-2 min-w-0 max-w-full">
                    {m.isImage && m.imageUrl ? (
                      <div className="flex flex-col gap-2">
                        {/* Custom Header indicating the Image Generator Engine */}
                        <div className="flex items-center gap-2 text-emerald-400 font-semibold text-xs select-none pb-1 border-b border-zinc-800/60">
                          <Image className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Generated by Vibranium AI Core Creative Engine</span>
                        </div>
                        {/* Clean representation of the text content / prompt */}
                        {m.content && (
                          <div className="text-zinc-300 text-sm mb-1 leading-relaxed min-w-0 max-w-full">
                            {renderFormattedMessageContent(m.content)}
                          </div>
                        )}
                        {/* Display of the generated image card with interactive hover states and clickable lightbox zoom */}
                        <div 
                          className="relative max-w-md rounded-xl overflow-hidden border border-zinc-800 bg-zinc-950 p-1 cursor-pointer group shadow-lg transition-all duration-200 hover:scale-[1.01]"
                          onClick={() => setLightboxImage({ src: m.imageUrl!, alt: "Generated Image" })}
                        >
                          <img
                            src={m.imageUrl}
                            alt="Generated Image"
                            referrerPolicy="no-referrer"
                            className="w-full max-h-[400px] object-contain rounded-lg transition-all duration-200 cursor-zoom-in"
                          />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center rounded-lg">
                            <span className="bg-zinc-900/90 text-white text-xs font-semibold px-3 py-1.5 rounded-full border border-zinc-800 flex items-center gap-1.5 shadow-md">
                              <Image className="h-3.5 w-3.5 text-emerald-400 animate-pulse" /> Click to Expand / View Fullscreen
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1 min-w-0 max-w-full">
                        {renderFormattedMessageContent(m.content)}
                      </div>
                    )}
                  </div>
                )}

                {/* Grounding/Search Sources */}
                {m.role === 'assistant' && m.sources && m.sources.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-zinc-800">
                    <span className="text-[10px] text-zinc-500 font-semibold block mb-1.5 uppercase tracking-wider flex items-center gap-1 select-none">
                      <Globe className="h-3 w-3 text-indigo-400" />
                      Sources Consulted ({m.sources.length})
                    </span>
                    <div className="flex flex-wrap gap-1.5 mt-1 max-h-24 overflow-y-auto">
                      {m.sources.map((src, sIdx) => (
                        <a
                          key={sIdx}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-[10px] text-indigo-300 font-mono transition-colors max-w-[200px] truncate"
                          title={src.title || src.uri}
                        >
                          <Globe className="h-2.5 w-2.5 text-zinc-500 shrink-0" />
                          <span className="truncate">{src.title || src.uri}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Inline Translation block if applicable */}
                {m.translatedContent && (
                  <div className="mt-3 pt-3 border-t border-zinc-800/80 text-xs text-indigo-300 leading-relaxed font-medium">
                    <span className="text-[9px] font-bold text-indigo-400 uppercase tracking-wider block mb-1">Translation:</span>
                    {renderFormattedMessageContent(m.translatedContent)}
                  </div>
                )}

                {/* Quota / Billing Upgrade banner if message indicates limit */}
                {m.role === 'assistant' && (m.content.includes('RESOURCE_EXHAUSTED') || m.content.includes('Quota') || m.content.includes('rate limit')) && (
                  <div className="mt-3 pt-2.5 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-3 bg-zinc-950/60 p-3 rounded-xl border border-indigo-500/20">
                    <div className="flex items-center gap-2 text-xs text-zinc-300 font-medium">
                      <Sparkles className="h-4 w-4 text-cyan-400 shrink-0" />
                      <span>Unlock top AI reasoning models & higher web search limits with Pro</span>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenUpgrade}
                      className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-zinc-200 text-black font-bold text-xs transition-colors shrink-0 cursor-pointer shadow-md"
                    >
                      Upgrade plan
                    </button>
                  </div>
                )}
              </div>

              {/* Message metadata / Toolbar */}
              <div className="flex items-center gap-2 mt-1.5 text-[10px] text-zinc-500 px-1 select-none">
                {m.modelUsed && <span className="font-mono text-[9px] text-indigo-400 bg-indigo-500/5 px-1.5 py-0.5 rounded border border-indigo-500/10">{m.modelUsed}</span>}
                
                {/* Speak Audio */}
                <button 
                  id={`bubble-speech-btn-${m.id}`}
                  onClick={() => triggerTTSIfNeeded(m.content, true, m.id)}
                  className={`transition-colors ${speakingMessageId === m.id ? 'text-indigo-400 font-bold animate-pulse' : 'hover:text-indigo-400'}`}
                  title={speakingMessageId === m.id ? "Stop speaking" : "Speak message aloud"}
                >
                  <Volume2 className={`h-3 w-3 ${speakingMessageId === m.id ? 'text-indigo-400 scale-110' : ''}`} />
                </button>

                {/* Copy message */}
                <button 
                  id={`bubble-copy-btn-${m.id}`}
                  onClick={() => handleCopyMessage(m.id, m.content)}
                  className="hover:text-indigo-400 transition-colors"
                  title="Copy message"
                >
                  {copiedId === m.id ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                </button>

                {/* Translate Toggle */}
                {m.role === 'assistant' && (
                  <div className="relative inline-block">
                    <button 
                      id={`bubble-translate-trigger-${m.id}`}
                      onClick={() => setTranslatingMessageId(translatingMessageId === m.id ? null : m.id)}
                      className="hover:text-indigo-400 transition-colors flex items-center gap-0.5"
                      title="Translate reply"
                    >
                      <Languages className="h-3 w-3" />
                      <span>Translate</span>
                    </button>

                    {translatingMessageId === m.id && (
                      <div className="absolute left-0 mt-1 z-30 flex items-center gap-1.5 bg-zinc-900 border border-zinc-800 p-2 rounded-md shadow-xl">
                        <select
                          id={`bubble-target-lang-${m.id}`}
                          value={messageTargetLang}
                          onChange={(e) => setMessageTargetLang(e.target.value)}
                          className="rounded bg-black border border-zinc-800 text-[10px] text-zinc-300 py-1 px-1.5 outline-none"
                        >
                          <option value="es">Spanish</option>
                          <option value="fr">French</option>
                          <option value="de">German</option>
                          <option value="zh">Chinese</option>
                          <option value="ja">Japanese</option>
                          <option value="hi">Hindi</option>
                          <option value="bn">Bengali</option>
                        </select>
                        <button
                          id={`bubble-translate-btn-${m.id}`}
                          onClick={() => handleTranslateBubble(m.id, m.content)}
                          className="bg-indigo-600 hover:bg-indigo-500 text-white rounded px-2 py-1 text-[10px] font-bold"
                        >
                          Go
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}

          {loadingResponse && (
            <div className="flex items-center gap-2 text-xs text-indigo-400 mr-auto font-mono select-none pl-1 animate-pulse">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
              <span>Vibranium AI is organizing a response...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      )}

      {/* API Warning notifications */}
      {error && (
        <div className="mx-6 mt-4 p-3.5 rounded-md bg-rose-500/10 border border-rose-500/20 text-xs text-rose-400 flex items-start gap-2 animate-fadeIn z-10 shrink-0">
          <AlertCircle className="h-4.5 w-4.5 shrink-0 text-rose-400" />
          <div className="leading-relaxed">
            <span className="font-bold">Communication block:</span> {error}
          </div>
        </div>
      )}

      {/* Floating Action / Text Bar Area */}
      <div className="p-3 md:p-6 bg-slate-50 dark:bg-[#0d0d0d] z-10 shrink-0 safe-pb">
        
        {/* Hidden file input for Upload files */}
        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={handleFileChange} 
          className="hidden" 
          id="hidden-file-uploader"
        />

        {/* Attached file visual preview chip */}
        {attachedFile && (
          <div className="group max-w-3xl mx-auto mb-2 flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/40 text-xs text-indigo-700 dark:text-indigo-300">
            <div className="flex items-center gap-2 truncate">
              <Paperclip className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400 shrink-0 animate-bounce" />
              <span className="truncate font-medium">{attachedFile.name}</span>
              <span className="text-[10px] text-indigo-600/70 dark:text-indigo-400/70 font-mono">({Math.round((attachedFile.content?.length || 0) / 1024 * 10) / 10} KB read)</span>
            </div>
            <button
              type="button"
              onClick={() => setAttachedFile(null)}
              className="w-0 opacity-0 overflow-hidden group-hover:w-4 group-hover:opacity-100 transition-all duration-200 ml-0 group-hover:ml-1 flex items-center justify-center p-0 rounded-full hover:bg-rose-500/20 text-rose-500 dark:text-rose-400 hover:text-white cursor-pointer shrink-0"
              title="Remove attachment"
            >
              <X className="h-3 w-3 shrink-0" />
            </button>
          </div>
        )}

        <form 
          onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }} 
          className="relative max-w-3xl mx-auto"
        >
          {isListening ? (
            <div className={`w-full rounded-full border bg-white dark:bg-[#111111] shadow-2xl py-2 md:py-2.5 pl-4 pr-3 flex flex-row items-center justify-between gap-2 md:gap-3 animate-fadeIn transition-all duration-300 ${
              loadingResponse 
                ? 'border-indigo-600/70 shadow-[0_0_22px_rgba(124,58,237,0.5)] ring-1 ring-indigo-500/30 animate-pulse' 
                : 'border-slate-200 dark:border-zinc-800 focus-within:border-zinc-700'
            }`}>
              {/* Left Side: Plus icon dropdown for web search, deep research, and files */}
              <div className="flex items-center shrink-0">
                <div className="relative shrink-0 select-none">
                  <button
                    id="chat-voice-plus-trigger"
                    type="button"
                    onClick={() => setIsPlusDropdownOpen(!isPlusDropdownOpen)}
                    className="flex items-center justify-center h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:border-zinc-800 dark:text-zinc-300 transition-colors cursor-pointer"
                    title="Add search tools or attach files"
                  >
                    <Plus className={`h-4.5 w-4.5 transition-transform duration-200 ${isPlusDropdownOpen ? 'rotate-45 text-indigo-500 dark:text-indigo-400' : ''}`} />
                  </button>

                  {isPlusDropdownOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setIsPlusDropdownOpen(false)} />
                      <div className="absolute left-0 bottom-full mb-3 w-56 rounded-xl bg-white/95 dark:bg-zinc-900/95 backdrop-blur border border-slate-200 dark:border-zinc-800 shadow-2xl p-2 z-50 flex flex-col gap-1 text-slate-800 dark:text-zinc-200">
                        
                        {/* Web Search button */}
                        <button
                          type="button"
                          id="tool-web-search-btn-voice"
                          onClick={() => {
                            setWebSearchEnabled(!webSearchEnabled);
                            if (!webSearchEnabled) {
                              setDeepResearchEnabled(false);
                            }
                            setIsPlusDropdownOpen(false);
                          }}
                          className={`w-full flex items-center justify-between p-2 rounded-lg transition-all text-xs font-semibold ${
                            webSearchEnabled 
                              ? 'bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-500/20 text-indigo-700 dark:text-[#a78bfa]' 
                              : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-zinc-800 border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <Globe className={`h-4 w-4 ${webSearchEnabled ? 'text-indigo-600 dark:text-[#a78bfa]' : 'text-slate-400 dark:text-zinc-400'}`} />
                            <div className="text-left">
                              <div>Web Search</div>
                              <div className="text-[9px] font-normal text-slate-500 dark:text-zinc-500">Enable real-time search grounding</div>
                            </div>
                          </div>
                          {webSearchEnabled && <Check className="h-3.5 w-3.5 text-indigo-600 dark:text-[#a78bfa] shrink-0" />}
                        </button>

                        {/* Deep Research button */}
                        <button
                          type="button"
                          id="tool-deep-research-btn-voice"
                          onClick={() => {
                            setDeepResearchEnabled(!deepResearchEnabled);
                            if (!deepResearchEnabled) {
                              setWebSearchEnabled(false);
                            }
                            setIsPlusDropdownOpen(false);
                          }}
                          className={`w-full flex items-center justify-between p-2 rounded-lg transition-all text-xs font-semibold ${
                            deepResearchEnabled 
                              ? 'bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-500/20 text-purple-700 dark:text-purple-300' 
                              : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-zinc-800 border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <Compass className={`h-4 w-4 ${deepResearchEnabled ? 'text-purple-600 dark:text-purple-400' : 'text-slate-400 dark:text-zinc-400'}`} />
                            <div className="text-left">
                              <div>Deep Research</div>
                              <div className="text-[9px] font-normal text-slate-500 dark:text-zinc-500">Exhaustive reasoning report</div>
                            </div>
                          </div>
                          {deepResearchEnabled && <Check className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400 shrink-0" />}
                        </button>

                        {/* Maps Grounding button */}
                        <button
                          type="button"
                          id="tool-maps-grounding-btn-voice"
                          onClick={() => {
                            setMapsGroundingEnabled(!mapsGroundingEnabled);
                            if (!mapsGroundingEnabled) {
                              setWebSearchEnabled(false);
                              setDeepResearchEnabled(false);
                              setThinkingModeEnabled(false);
                              setImageModeEnabled(false);
                            }
                            setIsPlusDropdownOpen(false);
                          }}
                          className={`w-full flex items-center justify-between p-2 rounded-lg transition-all text-xs font-semibold ${
                            mapsGroundingEnabled 
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400' 
                              : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-zinc-800 border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <Map className={`h-4 w-4 ${mapsGroundingEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-zinc-400'}`} />
                            <div className="text-left">
                              <div>Google Maps</div>
                              <div className="text-[9px] font-normal text-slate-500 dark:text-zinc-500">Inject dynamic Maps and Location data</div>
                            </div>
                          </div>
                          {mapsGroundingEnabled && <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                        </button>

                        <div className="h-px bg-slate-200 dark:bg-zinc-800/65 my-1" />

                        {/* Upload Files button */}
                        <button
                          type="button"
                          id="tool-upload-files-btn-voice"
                          onClick={() => {
                            fileInputRef.current?.click();
                            setIsPlusDropdownOpen(false);
                          }}
                          className="w-full flex items-center gap-2.5 p-2 rounded-lg text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-zinc-800 border border-transparent transition-all text-xs font-semibold"
                        >
                          <Paperclip className="h-4 w-4 text-slate-500 dark:text-zinc-400" />
                          <div className="text-left">
                            <div>Upload files</div>
                            <div className="text-[9px] font-normal text-slate-500 dark:text-zinc-500">Support desktop & mobile explorers</div>
                          </div>
                        </button>

                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Center: Dynamic Wave Line Visualizer & Real-time Transcript */}
              <div className="flex-1 min-w-0 flex flex-col items-center justify-center py-0.5">
                <VoiceVisualizer isListening={isListening} isPaused={isVoicePaused} />
                {input && (
                  <p className="text-[11px] text-slate-600 dark:text-zinc-400 font-medium truncate max-w-full px-2 mt-1 select-all animate-fadeIn" title={input}>
                    {input}
                  </p>
                )}
              </div>

              {/* Right Side: Pause/Resume control + Cancel Cross + Submit */}
              <div className="flex items-center gap-1.5 md:gap-2 shrink-0 select-none">
                {/* Pause Button */}
                <button
                  id="chat-voice-pause-btn"
                  type="button"
                  onClick={toggleVoicePause}
                  className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 transition-all ${
                    isVoicePaused 
                      ? 'bg-emerald-600/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600/35 animate-pulse' 
                      : 'bg-slate-100 border border-slate-300 text-slate-700 hover:text-slate-900 hover:bg-slate-200 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-zinc-700'
                  }`}
                  title={isVoicePaused ? 'Resume voice capture' : 'Pause voice capture'}
                >
                  {isVoicePaused ? <Play className="h-4 w-4 fill-current text-emerald-600 dark:text-emerald-400" /> : <Pause className="h-4 w-4 fill-current text-slate-800 dark:text-white" />}
                </button>

                {/* Finish / Accept Button (between pause and send) */}
                <button
                  id="chat-voice-cancel-btn"
                  type="button"
                  onClick={() => {
                    setIsListening(false);
                    setIsVoicePaused(false);
                    if (recognitionRef.current) {
                      try {
                        recognitionRef.current.stop();
                      } catch (err) {}
                    }
                  }}
                  className="flex items-center justify-center h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-600 hover:text-emerald-600 dark:bg-zinc-850 dark:hover:bg-zinc-750 dark:border-zinc-800 dark:text-zinc-400 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                  title="Accept voice capture"
                >
                  <Check className="h-4 w-4 text-slate-500 hover:text-emerald-600 dark:text-zinc-400 dark:hover:text-emerald-400" />
                </button>

                {/* Send / Stop Action */}
                <button
                  id="chat-submit-btn"
                  type="submit"
                  disabled={loadingResponse || !input.trim()}
                  className="h-8 w-8 rounded-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-600/20 text-white disabled:text-slate-400 dark:disabled:text-zinc-500 shadow-lg shadow-indigo-600/20 transition-all hover:scale-105 active:scale-95 disabled:hover:scale-100 disabled:active:scale-100 flex items-center justify-center cursor-pointer"
                  title="Send transcript"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : (
            /* Perplexity-style prompt container: input text bar on top above features */
            <div className={`w-full border bg-white dark:bg-[#111111] shadow-2xl rounded-2xl md:rounded-[24px] flex flex-col p-3.5 md:p-4 gap-3 transition-all duration-300 ${
              loadingResponse 
                ? 'border-indigo-600/70 shadow-[0_0_22px_rgba(124,58,237,0.5)] ring-1 ring-indigo-500/30 animate-pulse' 
                : 'border-slate-200 dark:border-zinc-800 focus-within:border-indigo-400 dark:focus-within:border-zinc-700 hover:border-slate-300 dark:hover:border-zinc-700/80'
            }`}>
            
              {/* Top Row: Full width input text bar */}
              <div className="w-full">
                <input
                  id="chat-input"
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  placeholder={
                    imageModeEnabled
                      ? "Describe the image you want Vibranium to create..."
                      : thinkingModeEnabled
                        ? "Deeply reason and ask Vibranium..."
                        : webSearchEnabled 
                          ? "Search web & ask Vibranium..." 
                          : mapsGroundingEnabled
                            ? "Ask Vibranium with Google Maps..."
                            : deepResearchEnabled
                              ? "Investigate deeply with Vibranium..."
                              : "Ask anything..."
                  }
                  disabled={loadingResponse}
                  className="w-full bg-transparent text-sm md:text-base text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 outline-none font-medium py-1 px-1 selection:bg-indigo-600 selection:text-white"
                />
              </div>

              {/* Bottom Row: Controls bar with Plus Icon & Badges on Left, Model Select, Dictation, & Send on Right */}
              <div className="flex items-center justify-between w-full pt-2 border-t border-slate-200 dark:border-zinc-900/60">
                
                {/* Left Side: Plus Icon dropdown & Active feature badges */}
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <div className="relative shrink-0 select-none">
                    <button
                      id="chat-plus-trigger"
                      type="button"
                      onClick={() => setIsPlusDropdownOpen(!isPlusDropdownOpen)}
                      className="flex items-center justify-center h-8 w-8 rounded-full bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:border-zinc-800 dark:text-zinc-300 transition-colors cursor-pointer"
                      title="Add search tools or attach files"
                    >
                      <Plus className={`h-4.5 w-4.5 transition-transform duration-200 ${isPlusDropdownOpen ? 'rotate-45 text-indigo-500 dark:text-indigo-400' : ''}`} />
                    </button>

                    {isPlusDropdownOpen && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setIsPlusDropdownOpen(false)} />
                        <div className="absolute left-0 bottom-full mb-3 w-56 rounded-xl bg-white/95 dark:bg-zinc-900/95 backdrop-blur border border-slate-200 dark:border-zinc-800 shadow-2xl p-2 z-50 flex flex-col gap-1 text-slate-800 dark:text-zinc-200">
                          
                          {/* Web Search button */}
                          <button
                            type="button"
                            id="tool-web-search-btn"
                            onClick={() => {
                              const nextVal = !webSearchEnabled;
                              setWebSearchEnabled(nextVal);
                              if (nextVal) {
                                setDeepResearchEnabled(false);
                                setThinkingModeEnabled(false);
                                setImageModeEnabled(false);
                                setMapsGroundingEnabled(false);
                              }
                              setIsPlusDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between p-2 rounded-lg transition-all text-xs font-semibold ${
                              webSearchEnabled 
                                ? 'bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-500/20 text-indigo-700 dark:text-[#a78bfa]' 
                                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-zinc-800 border border-transparent'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <Globe className={`h-4 w-4 ${webSearchEnabled ? 'text-indigo-600 dark:text-[#a78bfa]' : 'text-slate-500 dark:text-zinc-400'}`} />
                              <div className="text-left">
                                <div>Web Search</div>
                                <div className="text-[9px] font-normal text-slate-500 dark:text-zinc-500">Enable real-time search grounding</div>
                              </div>
                            </div>
                            {webSearchEnabled && <Check className="h-3.5 w-3.5 text-indigo-600 dark:text-[#a78bfa] shrink-0" />}
                          </button>

                          {/* Deep Research button */}
                          <button
                            type="button"
                            id="tool-deep-research-btn"
                            onClick={() => {
                              const nextVal = !deepResearchEnabled;
                              setDeepResearchEnabled(nextVal);
                              if (nextVal) {
                                setWebSearchEnabled(false);
                                setThinkingModeEnabled(false);
                                setImageModeEnabled(false);
                                setMapsGroundingEnabled(false);
                              }
                              setIsPlusDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between p-2 rounded-lg transition-all text-xs font-semibold ${
                              deepResearchEnabled 
                                ? 'bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-500/20 text-purple-700 dark:text-purple-300' 
                                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-zinc-800 border border-transparent'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <Compass className={`h-4 w-4 ${deepResearchEnabled ? 'text-purple-600 dark:text-purple-400' : 'text-slate-500 dark:text-zinc-400'}`} />
                              <div className="text-left">
                                <div>Deep Research</div>
                                <div className="text-[9px] font-normal text-slate-500 dark:text-zinc-500">Exhaustive reasoning report</div>
                              </div>
                            </div>
                            {deepResearchEnabled && <Check className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400 shrink-0" />}
                          </button>

                          {/* Thinking Mode button */}
                          <button
                            type="button"
                            id="tool-thinking-mode-btn"
                            onClick={() => {
                              const nextVal = !thinkingModeEnabled;
                              setThinkingModeEnabled(nextVal);
                              if (nextVal) {
                                setWebSearchEnabled(false);
                                setDeepResearchEnabled(false);
                                setImageModeEnabled(false);
                                setMapsGroundingEnabled(false);
                              }
                              setIsPlusDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between p-2 rounded-lg transition-all text-xs font-semibold ${
                              thinkingModeEnabled 
                                ? 'bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-500/20 text-amber-700 dark:text-amber-400' 
                                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-zinc-800 border border-transparent'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <Brain className={`h-4 w-4 ${thinkingModeEnabled ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-zinc-400'}`} />
                              <div className="text-left">
                                <div>Thinking Mode</div>
                                <div className="text-[9px] font-normal text-slate-500 dark:text-zinc-500">Advanced step-by-step reasoning</div>
                              </div>
                            </div>
                            {thinkingModeEnabled && <Check className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />}
                          </button>

                          {/* Create Image button */}
                          <button
                            type="button"
                            id="tool-create-image-btn"
                            onClick={() => {
                              const nextVal = !imageModeEnabled;
                              setImageModeEnabled(nextVal);
                              if (nextVal) {
                                setWebSearchEnabled(false);
                                setDeepResearchEnabled(false);
                                setThinkingModeEnabled(false);
                                setMapsGroundingEnabled(false);
                              }
                              setIsPlusDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between p-2 rounded-lg transition-all text-xs font-semibold ${
                              imageModeEnabled 
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400' 
                                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-zinc-800 border border-transparent'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <Image className={`h-4 w-4 ${imageModeEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-zinc-400'}`} />
                              <div className="text-left">
                                <div>Create Image</div>
                                <div className="text-[9px] font-normal text-slate-500 dark:text-zinc-500">Generate creative visual art</div>
                              </div>
                            </div>
                            {imageModeEnabled && <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                          </button>

                          {/* Maps Grounding button */}
                          <button
                            type="button"
                            id="tool-maps-grounding-btn"
                            onClick={() => {
                              const nextVal = !mapsGroundingEnabled;
                              setMapsGroundingEnabled(nextVal);
                              if (nextVal) {
                                setWebSearchEnabled(false);
                                setDeepResearchEnabled(false);
                                setThinkingModeEnabled(false);
                                setImageModeEnabled(false);
                              }
                              setIsPlusDropdownOpen(false);
                            }}
                            className={`w-full flex items-center justify-between p-2 rounded-lg transition-all text-xs font-semibold ${
                              mapsGroundingEnabled 
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400' 
                                : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-zinc-800 border border-transparent'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <Map className={`h-4 w-4 ${mapsGroundingEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-zinc-400'}`} />
                              <div className="text-left">
                                <div>Google Maps</div>
                                <div className="text-[9px] font-normal text-slate-500 dark:text-zinc-500">Inject dynamic Maps and Location data</div>
                              </div>
                            </div>
                            {mapsGroundingEnabled && <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                          </button>

                          <div className="h-px bg-slate-200 dark:bg-zinc-800/65 my-1" />

                          {/* Upload Files button */}
                          <button
                            type="button"
                            id="tool-upload-files-btn"
                            onClick={() => {
                              fileInputRef.current?.click();
                              setIsPlusDropdownOpen(false);
                            }}
                            className="w-full flex items-center gap-2.5 p-2 rounded-lg text-slate-700 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-300 dark:hover:text-white dark:hover:bg-zinc-800 border border-transparent transition-all text-xs font-semibold"
                          >
                            <Paperclip className="h-4 w-4 text-slate-500 dark:text-zinc-400" />
                            <div className="text-left">
                              <div>Upload files</div>
                              <div className="text-[9px] font-normal text-slate-500 dark:text-zinc-500">Support desktop & mobile explorers</div>
                            </div>
                          </button>

                        </div>
                      </>
                    )}
                  </div>

                  {/* Web Search purple active badge with hovered cancel cross */}
                  {webSearchEnabled && (
                    <div className="group flex items-center bg-[#7c3aed]/10 border border-[#7c3aed]/25 hover:border-[#7c3aed]/50 text-[#a78bfa] text-[11px] px-2 py-0.5 rounded-full font-semibold select-none whitespace-nowrap transition-all duration-200">
                      <div className="flex items-center gap-1.5">
                        <Globe className="h-3.5 w-3.5 shrink-0 text-[#a78bfa]" />
                        <span>Web Search</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setWebSearchEnabled(false);
                        }}
                        className="w-0 opacity-0 overflow-hidden group-hover:w-4 group-hover:opacity-100 transition-all duration-200 ml-0 group-hover:ml-1.5 flex items-center justify-center p-0 rounded-full hover:bg-[#7c3aed]/20 text-[#a78bfa] hover:text-white cursor-pointer shrink-0"
                        title="Disable Web Search"
                      >
                        <X className="h-3 w-3 shrink-0" />
                      </button>
                    </div>
                  )}

                  {/* Deep Research pink active badge with hovered cancel cross */}
                  {deepResearchEnabled && (
                    <div className="group flex items-center bg-pink-500/10 border border-pink-500/25 text-pink-300 text-[11px] px-2 py-0.5 rounded-full font-semibold select-none whitespace-nowrap transition-all duration-200">
                      <div className="flex items-center gap-1.5">
                        <Compass className="h-3.5 w-3.5 shrink-0 text-pink-400 animate-spin" style={{ animationDuration: '6s' }} />
                        <span>Deep Research</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setDeepResearchEnabled(false);
                        }}
                        className="w-0 opacity-0 overflow-hidden group-hover:w-4 group-hover:opacity-100 transition-all duration-200 ml-0 group-hover:ml-1.5 flex items-center justify-center p-0 rounded-full hover:bg-pink-500/20 text-pink-300 hover:text-white cursor-pointer shrink-0"
                        title="Disable Deep Research"
                      >
                        <X className="h-3 w-3 shrink-0" />
                      </button>
                    </div>
                  )}

                  {/* Thinking Mode amber active badge with hovered cancel cross */}
                  {thinkingModeEnabled && (
                    <div className="group flex items-center bg-amber-500/10 border border-amber-500/25 text-amber-400 text-[11px] px-2 py-0.5 rounded-full font-semibold select-none whitespace-nowrap transition-all duration-200">
                      <div className="flex items-center gap-1.5">
                        <Brain className="h-3.5 w-3.5 shrink-0 text-amber-400 animate-pulse" />
                        <span>Thinking Mode</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setThinkingModeEnabled(false);
                        }}
                        className="w-0 opacity-0 overflow-hidden group-hover:w-4 group-hover:opacity-100 transition-all duration-200 ml-0 group-hover:ml-1.5 flex items-center justify-center p-0 rounded-full hover:bg-amber-500/20 text-amber-400 hover:text-white cursor-pointer shrink-0"
                        title="Disable Thinking Mode"
                      >
                        <X className="h-3 w-3 shrink-0" />
                      </button>
                    </div>
                  )}

                  {/* Create Image emerald active badge with hovered cancel cross */}
                  {imageModeEnabled && (
                    <div className="group flex items-center bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-[11px] px-2 py-0.5 rounded-full font-semibold select-none whitespace-nowrap transition-all duration-200">
                      <div className="flex items-center gap-1.5">
                        <Image className="h-3.5 w-3.5 shrink-0 text-emerald-400 animate-pulse" />
                        <span>Create Image</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setImageModeEnabled(false);
                        }}
                        className="w-0 opacity-0 overflow-hidden group-hover:w-4 group-hover:opacity-100 transition-all duration-200 ml-0 group-hover:ml-1.5 flex items-center justify-center p-0 rounded-full hover:bg-emerald-500/20 text-emerald-400 hover:text-white cursor-pointer shrink-0"
                        title="Disable Create Image"
                      >
                        <X className="h-3 w-3 shrink-0" />
                      </button>
                    </div>
                  )}

                  {/* Google Maps active badge with hovered cancel cross */}
                  {mapsGroundingEnabled && (
                    <div className="group flex items-center bg-teal-500/10 border border-teal-500/25 text-teal-300 text-[11px] px-2 py-0.5 rounded-full font-semibold select-none whitespace-nowrap transition-all duration-200">
                      <div className="flex items-center gap-1.5">
                        <Map className="h-3.5 w-3.5 shrink-0 text-teal-400 animate-pulse" />
                        <span>Google Maps</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setMapsGroundingEnabled(false);
                        }}
                        className="w-0 opacity-0 overflow-hidden group-hover:w-4 group-hover:opacity-100 transition-all duration-200 ml-0 group-hover:ml-1.5 flex items-center justify-center p-0 rounded-full hover:bg-teal-500/20 text-teal-300 hover:text-white cursor-pointer shrink-0"
                        title="Disable Google Maps"
                      >
                        <X className="h-3 w-3 shrink-0" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Right Side: Model Selector + Dictation Mic + Send Button */}
                <div className="flex items-center gap-1.5 md:gap-2 shrink-0 select-none">
                  
                  {/* Model Dropdown Selector */}
                  {renderModelSelectorDropdown('up')}

                  {/* Voice dictate mic button */}
                  <button
                    id="chat-mic-btn"
                    type="button"
                    onClick={toggleListening}
                    className={`rounded-full p-2 transition-all ${
                      isListening 
                        ? 'bg-indigo-600 text-white animate-pulse shadow shadow-indigo-600/35' 
                        : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
                    }`}
                    title={isListening ? 'Stop capturing voice' : 'Dictate message'}
                  >
                    {isListening ? <MicOff className="h-4.5 w-4.5" /> : <Mic className="h-4.5 w-4.5" />}
                  </button>

                  {/* Submit or Stop button */}
                  {loadingResponse ? (
                    <button
                      id="chat-stop-btn"
                      type="button"
                      onClick={handleStopGeneration}
                      className="rounded-full bg-indigo-600 hover:bg-indigo-500 p-2 text-white shadow-lg shadow-indigo-600/30 transition-all hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer"
                      title="Stop generating response"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                    </button>
                  ) : (
                    <button
                      id="chat-submit-btn"
                      type="submit"
                      disabled={!input.trim()}
                      className="rounded-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-600/20 p-2 text-white disabled:text-zinc-500 shadow-lg shadow-indigo-600/20 transition-all hover:scale-105 active:scale-95 disabled:hover:scale-100 disabled:active:scale-100 flex items-center justify-center cursor-pointer"
                      title="Send message"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  )}

                </div>

              </div>
            </div>
          )}
        </form>

      </div>

      {/* Toast Popup Notification */}
      {toastMessage && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-5 py-3 rounded-md bg-zinc-900 border border-zinc-800 text-xs font-semibold text-white shadow-2xl animate-fadeIn select-none">
          <Sparkles className="h-4 w-4 text-indigo-400 animate-pulse" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Expanded Full Screen Image Lightbox Modal */}
      {lightboxImage && (
        <div 
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/95 backdrop-blur-md p-4 animate-fadeIn"
          onClick={() => setLightboxImage(null)}
        >
          {/* Top Control Bar */}
          <div 
            className="absolute top-0 left-0 right-0 h-16 bg-gradient-to-b from-black/80 to-transparent flex items-center justify-between px-6 z-10"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Title / Info */}
            <div className="flex flex-col select-none">
              <span className="text-sm font-semibold text-zinc-100 truncate max-w-[280px] md:max-w-md">
                {lightboxImage.alt || "Expanded Image View"}
              </span>
              <span className="text-[10px] text-zinc-400 font-mono">
                Vibranium Creative Gallery
              </span>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2.5">
              {/* Download Button */}
              <button
                type="button"
                onClick={async (e) => {
                  e.stopPropagation();
                  try {
                    const response = await fetch(lightboxImage.src);
                    const blob = await response.blob();
                    const url = window.URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    // Generate a nice clean file name
                    const cleanName = (lightboxImage.alt || "vibranium-artwork")
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "-")
                      .substring(0, 30);
                    link.download = `${cleanName || 'vibranium-generated'}.png`;
                    document.body.appendChild(link);
                    link.click();
                    document.body.removeChild(link);
                    window.URL.revokeObjectURL(url);
                    showToast("Downloaded image successfully!");
                  } catch (err) {
                    console.error("Failed to download image direct link:", err);
                    // Fallback to open in new window if download blocks
                    const newWindow = window.open();
                    if (newWindow) {
                      newWindow.document.write(`<img src="${lightboxImage.src}" alt="${lightboxImage.alt}" style="max-width:100%;" />`);
                    } else {
                      showToast("Could not download. Long-press image to save.");
                    }
                  }
                }}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-xs text-zinc-300 hover:text-white transition-all font-semibold active:scale-95"
                title="Download full quality image"
              >
                <Download className="h-4 w-4 text-emerald-400" />
                <span className="hidden sm:inline">Download</span>
              </button>

              {/* Close Button */}
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="p-2 rounded-lg bg-zinc-900/80 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 hover:border-zinc-700 transition-colors cursor-pointer"
                title="Close Lightbox (Esc)"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>

          {/* Centered Image display container */}
          <div 
            className="w-full max-w-5xl max-h-[80vh] flex items-center justify-center relative mt-12"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxImage.src}
              alt={lightboxImage.alt}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[75vh] object-contain rounded-xl shadow-[0_0_50px_rgba(0,0,0,0.8)] border border-zinc-850 select-none animate-zoomIn cursor-zoom-out"
              onClick={() => setLightboxImage(null)}
            />
          </div>

          {/* Interactive Hint Banner at bottom */}
          <p className="text-[11px] text-zinc-500 font-medium select-none text-center mt-6 tracking-wide animate-fadeIn">
            Click anywhere on the backdrop or press <kbd className="bg-zinc-900 px-1.5 py-0.5 rounded text-zinc-400 border border-zinc-800 font-mono text-[10px] mx-1">ESC</kbd> to return to chat.
          </p>
        </div>
      )}

    </div>
  );
}
