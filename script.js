// =========================
// Config
// =========================
const PERPLEXITY_API_KEY = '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';
const PERPLEXITY_API_URL = 'https://api.perplexity.ai/chat/completions';
const PAGE_SIZE = 2; // show no more than 2 car cards per page
let conversationHistory = [];

// =========================
/* Hardcoded Car Data
   Mapped: Compact→Small, Saloon→Medium, SUV→Large */
// =========================
const carData = [
  { manufacturer: "Audi", model: "A3", price: "£32,000", colors: ["White", "Black", "Blue", "Red"], type: "Small", fuel: "Petrol / Diesel" },
  { manufacturer: "Audi", model: "A4", price: "£39,000", colors: ["Silver", "Grey", "Red", "Black"], type: "Medium", fuel: "Petrol / Diesel / Hybrid" },
  { manufacturer: "Audi", model: "Q3", price: "£38,000", colors: ["Grey", "Yellow", "Black", "White"], type: "Large", fuel: "Petrol / Diesel" },
  { manufacturer: "Audi", model: "e-tron", price: "£65,000", colors: ["Grey", "White", "Black"], type: "Large", fuel: "Electric" },
  { manufacturer: "BMW", model: "1 Series", price: "£31,000", colors: ["White", "Black", "Blue", "Melbourne Red"], type: "Small", fuel: "Petrol / Diesel" },
  { manufacturer: "BMW", model: "3 Series", price: "£41,000", colors: ["White", "Grey", "Blue", "Black"], type: "Medium", fuel: "Petrol / Diesel / Hybrid" },
  { manufacturer: "BMW", model: "X1", price: "£36,000", colors: ["White", "Bay", "Silver", "Sapphire"], type: "Large", fuel: "Petrol / Diesel / Hybrid" },
  { manufacturer: "BMW", model: "i4", price: "£52,000", colors: ["Green", "Grey", "White", "Black"], type: "Medium", fuel: "Electric" },
  { manufacturer: "Mercedes", model: "A-Class", price: "£33,000", colors: ["White", "Black", "Grey"], type: "Small", fuel: "Petrol / Diesel" },
  { manufacturer: "Mercedes", model: "C-Class", price: "£43,000", colors: ["Silver", "Black", "Red", "Grey"], type: "Medium", fuel: "Petrol / Diesel / Hybrid" },
  { manufacturer: "Mercedes", model: "GLC", price: "£51,000", colors: ["White", "Black", "Grey", "Green"], type: "Large", fuel: "Petrol / Diesel / Hybrid" },
  { manufacturer: "Mercedes", model: "EQA", price: "£50,000", colors: ["White", "Black", "Grey", "Silver"], type: "Large", fuel: "Electric" }
];

// =========================
// DOM + Events
// =========================
const chatMessages = document.getElementById('chatMessages');
const userInput = document.getElementById('userInput');
const sendButton = document.getElementById('sendButton');
let sending = false;

if (sendButton) sendButton.addEventListener('click', handleUserMessage);
if (userInput) userInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') handleUserMessage(); });

// =========================
// Utilities
// =========================
function stripCitations(text) {
  if (!text) return text;
  return text
    .replace(/\s*(?:\[(?:\d+)\])+\s*/g, ' ')
    .replace(/\s*\[(?:\d+(?:\s*,\s*)?)+\]\s*/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function formatApiTextAsBullets(apiText) {
  const sanitized = stripCitations(apiText || '');
  const text = sanitized.replace(/\r/g, '').trim();
  const ul = document.createElement('ul');
  if (!text) { ul.innerHTML = '<li>How can I help with your car search today?</li>'; return ul; }
  let lines = text.split(/\n+/).map(l => l.trim()).filter(Boolean);
  if (lines.length === 1) lines = lines[0].split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);
  else lines = lines.map(line => line.replace(/^[-*•]\s*/, ''));
  const topFive = lines.slice(0, 5).map(x => x.length > 240 ? x.slice(0, 237) + '…' : x);
  topFive.forEach(item => { const li = document.createElement('li'); li.textContent = item; ul.appendChild(li); });
  return ul;
}

// =========================
// Inventory query (with synonyms)
// =========================
function queryCarData(userMessage) {
  const messageLower = userMessage.toLowerCase();
  let results = [...carData];
  let requestedColors = [];

  // Manufacturer
  if (messageLower.includes('audi')) results = results.filter(c => c.manufacturer === 'Audi');
  else if (messageLower.includes('bmw')) results = results.filter(c => c.manufacturer === 'BMW');
  else if (messageLower.includes('mercedes') || messageLower.includes('mercedes-benz')) results = results.filter(c => c.manufacturer === 'Mercedes');

  // Model
  const modelPatterns = [
    { pattern: /\beqa\b/i, model: 'EQA' },
    { pattern: /\be-tron\b|etron/i, model: 'e-tron' },
    { pattern: /\bglc\b/i, model: 'GLC' },
    { pattern: /\ba3\b/i, model: 'A3' },
    { pattern: /\ba4\b/i, model: 'A4' },
    { pattern: /\bq3\b/i, model: 'Q3' },
    { pattern: /\b1 series\b|1series/i, model: '1 Series' },
    { pattern: /\b3 series\b|3series/i, model: '3 Series' },
    { pattern: /\bx1\b/i, model: 'X1' },
    { pattern: /\bi4\b/i, model: 'i4' },
    { pattern: /\ba-class\b|aclass/i, model: 'A-Class' },
    { pattern: /\bc-class\b|cclass/i, model: 'C-Class' }
  ];
  for (const m of modelPatterns) {
    if (m.pattern.test(userMessage)) { results = results.filter(c => c.model === m.model); break; }
  }

  // Type synonyms
  const isLarge = /\b(suv|large)\b/i.test(userMessage);
  const isMedium = /\b(saloon|sedan|medium)\b/i.test(userMessage);
  const isSmall = /\b(compact|small|hatchback)\b/i.test(userMessage);
  if (isLarge) results = results.filter(c => c.type.toLowerCase() === 'large');
  else if (isMedium) results = results.filter(c => c.type.toLowerCase() === 'medium');
  else if (isSmall) results = results.filter(c => c.type.toLowerCase() === 'small');

  // Fuel
  if (messageLower.includes('electric')) results = results.filter(c => c.fuel.toLowerCase().includes('electric'));
  else if (messageLower.includes('hybrid')) results = results.filter(c => c.fuel.toLowerCase().includes('hybrid'));
  else if (messageLower.includes('petrol')) results = results.filter(c => c.fuel.toLowerCase().includes('petrol'));
  else if (messageLower.includes('diesel')) results = results.filter(c => c.fuel.toLowerCase().includes('diesel'));

  // Colors
  const colorList = ['white','black','grey','gray','blue','red','silver','green','yellow','bay','sapphire','melbourne red'];
  const requested = colorList.filter(col => messageLower.includes(col));
  requestedColors = requested.map(col => col === 'gray' ? 'Grey' : (col[0].toUpperCase()+col.slice(1)));
  if (requestedColors.length > 0) {
    results = results.filter(c => c.colors.some(col => requestedColors.some(rc => col.toLowerCase().includes(rc.toLowerCase()))));
  }

  // Price
  const priceNumberMatch =
    messageLower.match(/(?:under|below|less than|cheaper than)\s*£?\s*([\d,]+)\s*k?\b/) ||
    messageLower.match(/£\s*([\d,]+)/);
  if (priceNumberMatch) {
    let num = priceNumberMatch[1].replace(/,/g, '');
    let maxPrice = parseInt(num, 10);
    if (/\bk\b/.test(messageLower)) maxPrice *= 1000;
    results = results.filter(c => parseInt(c.price.replace(/[£,]/g, ''), 10) <= maxPrice);
  }

  return { cars: results, requestedColors };
}

// =========================
// Cards + Pagination DOM
// =========================
function generateCarCard(car, requestedColors = []) {
  let displayColors = car.colors;
  if (requestedColors.length > 0) {
    const filtered = car.colors.filter(c => requestedColors.some(rc => c.toLowerCase().includes(rc.toLowerCase())));
    if (filtered.length > 0) displayColors = filtered;
  }
  const card = document.createElement('div');
  card.className = 'car-card';
  card.innerHTML = `
    <h3>${car.manufacturer} ${car.model}</h3>
    <p><strong>Type:</strong> ${car.type}</p>
    <p><strong>Price:</strong> ${car.price}</p>
    <p><strong>Fuel:</strong> ${car.fuel}</p>
    <p><strong>Colors:</strong> ${displayColors.join(", ")}</p>
  `;
  return card.outerHTML;
}

function buildPaginatedResponse(apiBulletsNode, cars) {
  const messageContent = document.createElement('div');
  messageContent.className = 'message-content';
  messageContent.setAttribute('data-paginated', 'true');

  // API bullets
  messageContent.appendChild(apiBulletsNode);

  // No cars to show
  if (!cars || cars.length === 0) return messageContent;

  // Containers
  const cardsWrap = document.createElement('div');
  cardsWrap.style.marginTop = '12px';
  const controlsWrap = document.createElement('div');

  let currentPage = 0;
  const totalPages = Math.max(1, Math.ceil(cars.length / PAGE_SIZE));

  function renderPage(pageIndex) {
    currentPage = Math.max(0, Math.min(pageIndex, totalPages - 1));
    const start = currentPage * PAGE_SIZE;
    const slice = cars.slice(start, start + PAGE_SIZE);

    // Page cards (max 2 per PAGE_SIZE)
    cardsWrap.innerHTML = `<div class="car-grid">${slice.map(c => generateCarCard(c)).join('')}</div>`;

    // Controls
    controlsWrap.innerHTML = `
      <div class="pagination-controls" style="display:flex;gap:8px;align-items:center;justify-content:flex-end;margin:10px 0 0 0;">
        <button type="button" class="page-prev" ${currentPage === 0 ? 'disabled' : ''}>Prev</button>
        <span>Page ${currentPage + 1} of ${totalPages}</span>
        <button type="button" class="page-next" ${currentPage >= totalPages - 1 ? 'disabled' : ''}>Next</button>
      </div>
    `;
    const prevBtn = controlsWrap.querySelector('.page-prev');
    const nextBtn = controlsWrap.querySelector('.page-next');
    if (prevBtn) prevBtn.onclick = () => renderPage(currentPage - 1);
    if (nextBtn) nextBtn.onclick = () => renderPage(currentPage + 1);
  }

  renderPage(0);
  messageContent.appendChild(cardsWrap);
  messageContent.appendChild(controlsWrap);
  return messageContent;
}

// =========================
// Chat UI
// =========================
function displayMessage(content, sender = 'bot', allowHTML = false) {
  const wrapper = document.createElement('div');
  wrapper.className = sender === 'user' ? 'user-message' : 'bot-message';

  if (allowHTML && content instanceof HTMLElement) {
    wrapper.appendChild(content);
  } else if (allowHTML && typeof content === 'string') {
    const temp = document.createElement('div');
    temp.innerHTML = content;
    while (temp.firstChild) wrapper.appendChild(temp.firstChild);
  } else {
    const div = document.createElement('div');
    div.className = 'message-content';
    div[allowHTML ? 'innerHTML' : 'innerText'] = content;
    wrapper.appendChild(div);
  }

  chatMessages.appendChild(wrapper);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function showTypingIndicator() {
  const indicator = document.createElement('div');
  indicator.id = 'typingIndicator';
  indicator.className = 'bot-message';
  indicator.innerHTML = '<div class="message-content">Typing...</div>';
  chatMessages.appendChild(indicator);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}
function hideTypingIndicator() {
  const indicator = document.getElementById('typingIndicator');
  if (indicator) indicator.remove();
}

// =========================
/* Assistant: API-first text + paginated inventory (2 per page) */
// =========================
async function getAIResponse(userMessage) {
  const { cars, requestedColors } = queryCarData(userMessage);

  const wantsInventory =
    /\b(show|list|find|have|available|inventory|range|options?)\b/i.test(userMessage) ||
    /\b(suvs?|large|saloons?|sedans?|medium|compacts?|hatchbacks?|small)\b/i.test(userMessage) ||
    /\baudi\b|\bbmw\b|\bmercedes\b/i.test(userMessage);

  const systemPrompt = `You are an AI car assistant for a UK dealership focused on Audi, BMW, and Mercedes.
- Handle greetings and general questions conversationally and concisely.
- Respond using up to five concise bullet points only (no citations).
- If giving specs/features not in local inventory, note that figures may vary by trim/year and UK market.
- Do not claim live stock availability. Local inventory cards are appended by the UI.`;

  const payload = {
    model: "sonar-pro",
    messages: [
      { role: "system", content: systemPrompt },
      ...conversationHistory,
      { role: "user", content: userMessage }
    ],
    max_tokens: 450,
    temperature: 0.3,
    top_p: 0.9
  };

  let apiText = '';
  try {
    const res = await fetch(PERPLEXITY_API_URL, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${PERPLEXITY_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`Perplexity API error: ${res.status}`);
    const data = await res.json();
    apiText = data?.choices?.[0]?.message?.content?.trim() || 'How can I help with your car search today?';
    conversationHistory.push({ role: 'user', content: userMessage });
    conversationHistory.push({ role: 'assistant', content: apiText });
  } catch {
    apiText = 'How can I help with your car search today?';
  }

  const bulletsNode = formatApiTextAsBullets(apiText);

  // Strict type enforcement when the user asks
  let filtered = [];
  if (wantsInventory && cars && cars.length > 0) {
    filtered = cars;
    const typeHintLarge = /\b(suvs?|large)\b/i.test(userMessage);
    const typeHintMedium = /\b(saloons?|sedans?|medium)\b/i.test(userMessage);
    const typeHintSmall = /\b(compacts?|hatchbacks?|small)\b/i.test(userMessage);
    if (typeHintLarge) filtered = filtered.filter(c => c.type.toLowerCase() === 'large');
    else if (typeHintMedium) filtered = filtered.filter(c => c.type.toLowerCase() === 'medium');
    else if (typeHintSmall) filtered = filtered.filter(c => c.type.toLowerCase() === 'small');
  }

  return buildPaginatedResponse(bulletsNode, filtered);
}

// =========================
// Orchestration
// =========================
async function handleUserMessage() {
  if (sending) return;
  const message = (userInput?.value || '').trim();
  if (!message) return;
  sending = true;
  displayMessage(message, 'user');
  userInput.value = '';
  showTypingIndicator();
  try {
    const node = await getAIResponse(message);
    hideTypingIndicator();
    displayMessage(node, 'bot', true);
  } catch (e) {
    hideTypingIndicator();
    displayMessage('Sorry, there was a problem processing your request.', 'bot');
  } finally {
    sending = false;
  }
}




