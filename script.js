const TWELVE_DATA_API_KEY = '45e3678586f549bda73a5026e925eb56'; 
const INDIAN_TICKERS = [
    { symbol: 'RELIANCE', exchange: 'BSE' }, { symbol: 'TCS', exchange: 'BSE' }, 
    { symbol: 'HDFCBANK', exchange: 'NSE' }, { symbol: 'INFY', exchange: 'NSE' },
    { symbol: 'ICICIBANK', exchange: 'NSE' }, { symbol: 'SBIN', exchange: 'NSE' },
    { symbol: 'HINDUNILVR', exchange: 'NSE' }
]; 
const QUOTE_BASE_URL = 'https://api.twelvedata.com/quote'; 
const SEARCH_BASE_URL = 'https://api.twelvedata.com/symbol_search';

//only to convert amount into rupees format
function formatRupees(amount) {
    if (isNaN(amount) || amount === null) return '₹ N/A';
    return amount.toLocaleString('en-IN', { style: 'currency', currency: 'INR' });
}

function calculateFutureValue(PV, rate, n) {
    const r = rate / 100;
    return PV * Math.pow((1 + r), n);
}

function appendStockToTable(tbody, stock) {
    const row = tbody.insertRow(0); 
    const change = stock.change;
    
    row.insertCell().textContent = stock.name;
    row.insertCell().textContent = stock.symbol;
    row.insertCell().textContent = formatRupees(stock.price); 
    
    const changeCell = row.insertCell();
    if (change !== null) {
        changeCell.textContent = change.toFixed(2) + '%';
        changeCell.style.color = change >= 0 ? 'green' : 'red';
    } else {
        changeCell.textContent = 'N/A';
        changeCell.style.color = 'gray';
    }
}

// --- DYNAMIC STOCK INPUT (Add/Load Fields) ---

function addStockField(name = '', amount = '') {
    const container = document.getElementById('individual-stocks-container');
    if (!container) return;
    
    const div = document.createElement('div');
    div.classList.add('stock-holding');//gives access to all the classes added in the css file
    div.innerHTML = `
        <label>Stock Name:</label>
        <input type="text" class="stock-name" value="${name}" placeholder="e.g., RELIANCE" style="width: 40%; display: inline-block;">
        
        <label>Amount (₹):</label>
        <input type="number" class="stock-amount" value="${amount}" min="0" placeholder="e.g., 50000" style="width: 40%; display: inline-block;">
        
        <button type="button" onclick="this.parentNode.remove()">X</button>
        <br><br>
    `;
    container.appendChild(div);//which was stored in computer's memory is now shown to the user 
}

function loadStockInputs() {
    const data = JSON.parse(localStorage.getItem('stockData')) || {};//local storage is used to store data in the browser
    const container = document.getElementById('individual-stocks-container');
    if (!container) return;
    
    container.innerHTML = ''; 

    if (data.holdings && data.holdings.length > 0) {
        data.holdings.forEach(holding => {
            addStockField(holding.name, holding.amount);
        });
    } else {
        addStockField(); 
    }
}


// --- API SEARCH IMPLEMENTATION (Twelve Data) ---
// (searchStockName and selectStock functions are left as they were fully debugged in the last step)
async function searchStockName() {
    const inputElement = document.getElementById('name-input');
    const resultsDiv = document.getElementById('search-results');
    
    if (!inputElement || !resultsDiv) {
        return; 
    }

    const keywords = inputElement.value.trim();
    resultsDiv.innerHTML = ''; 

    if (keywords.length < 1) { 
        resultsDiv.innerHTML = '<li>Start typing to search globally...</li>';
        return; 
    } 

    resultsDiv.innerHTML = '<li>Searching...</li>';

    const url = `${SEARCH_BASE_URL}?symbol=${keywords}&outputsize=20&apikey=${TWELVE_DATA_API_KEY}`;
    
    try {
        const response = await fetch(url);
        if (!response.ok) {
            resultsDiv.innerHTML = '<li>Network Error: Could not reach API.</li>';
            return;
        }

        const data = await response.json(); 
        
        resultsDiv.innerHTML = ''; 

        if (data.status === "error") {
             resultsDiv.innerHTML = `<li>API Error: ${data.message}. Try again later.</li>`;
             return;
        }

        if (data.data && data.data.length > 0) {
            data.data.forEach(match => {
                const symbol = match.symbol;
                const name = match.instrument_name;
                const exchange = match.exchange;

                const listItem = document.createElement('li');
                listItem.textContent = `${name} (${symbol}:${exchange}) [${exchange}]`; 
                listItem.onclick = () => selectStock(`${symbol}:${exchange}`, name); 
                resultsDiv.appendChild(listItem);
            });
        } else {
            resultsDiv.innerHTML = '<li>No global matches found.</li>';
        }
        
    } catch (error) {
        console.error("Error during symbol search:", error);
        resultsDiv.innerHTML = '<li>Search failed (Check connection).</li>';
    }
}


async function selectStock(fullTicker, name) {
    const resultsDiv = document.getElementById('search-results');
    const tbody = document.getElementById('stock-table-body');
    const inputElement = document.getElementById('name-input');
    
    resultsDiv.innerHTML = ''; //Clears the list of search results immediately after the user clicks one.
    if (inputElement) inputElement.value = name; 

    tbody.innerHTML = ''; //clears the stock table before showing new results
    const loadingRow = tbody.insertRow(0);
    loadingRow.id = 'loading-search-row';
    loadingRow.innerHTML = `<td colspan="4" style="background-color: #ffe0b2;">Fetching price for ${name}...</td>`;

    const url = `${QUOTE_BASE_URL}?symbol=${fullTicker}&apikey=${TWELVE_DATA_API_KEY}`;
    
    try {
        const response = await fetch(url);
        if (!response.ok) {
            loadingRow.innerHTML = `<td colspan="4" style="color: var(--color-danger);">Network Error: Could not reach price server for ${name}.</td>`;
            console.error(`Network Error for ${fullTicker}: ${response.status}`);
            return;
        }

        const data = await response.json(); 
        loadingRow.remove();

        if (data.status === "error") {
             const errorMessage = data.message || "Price data not available on current plan (Subscription required for Indian stocks).";
             tbody.innerHTML = `<tr class="error-row"><td colspan="4" style="color: var(--color-danger);">${errorMessage}</td></tr>`;
             return;
        }

        if (data.close) { 
            const stock = {
                symbol: data.symbol,
                name: data.name, 
                price: parseFloat(data.close),
                change: parseFloat(data.change.percent) 
            };
            
            appendStockToTable(tbody, stock);
        } else {
            tbody.innerHTML = `<tr class="error-row"><td colspan="4" style="color: var(--color-danger);">Error: Price data is empty for ${name}. Check ticker suffix.</td></tr>`;
        }
        
    } catch (error) {
        console.error(`Error fetching price for ${fullTicker}:`, error);
        loadingRow.remove();
        tbody.innerHTML = `<tr class="error-row"><td colspan="4" style="color: var(--color-danger);">Fatal Error. Check console (F12).</td></tr>`;
    }
}
// --- DATA SAVING (Consolidated MF Logic) ---

function saveStockData() {
    const stockInputs = [];
    const container = document.getElementById('individual-stocks-container');
    const holdingDivs = container.querySelectorAll('.stock-holding');

    holdingDivs.forEach(div => {
        const nameInput = div.querySelector('.stock-name');
        const amountInput = div.querySelector('.stock-amount');
        
        if (nameInput.value && amountInput.value) {
            stockInputs.push({ name: nameInput.value.trim(), amount: parseFloat(amountInput.value) });
        }
    });

    const data = {
        stockInvest: parseFloat(document.getElementById('stock-invest').value) || 0,
        holdings: stockInputs 
    };
    localStorage.setItem('stockData', JSON.stringify(data));
    alert('Stock Holdings saved! Now proceed to the calculator.');
    window.location.href = 'calculator_input.html'; 
}

function saveCalculatorData() {
    const data = {
        pv: parseFloat(document.getElementById('pv').value) || 0,
        rate: parseFloat(document.getElementById('rate').value) || 0,
        years: parseFloat(document.getElementById('years').value) || 0
    };
    localStorage.setItem('calculatorData', JSON.stringify(data));
    alert('Calculator data saved! Now proceed to Mutual Funds.');
    window.location.href = 'mf_input.html'; 
}

function saveConsolidatedMFData() {
    const mfData = {
        mfInvest: parseFloat(document.getElementById('mf-invest').value) || 0,
        largeCap: parseFloat(document.getElementById('largecap').value) || 0,
        midCap: parseFloat(document.getElementById('midcap').value) || 0,
        smallCap: parseFloat(document.getElementById('smallcap').value) || 0
    };
    
    localStorage.setItem('mfData', JSON.stringify(mfData));
    alert('Mutual Fund data saved! Redirecting to dashboard.');
    window.location.href = 'dashboard.html';
}


function loadData() {
    const stock = JSON.parse(localStorage.getItem('stockData')) || {};
    const mf = JSON.parse(localStorage.getItem('mfData')) || {};
    const calculator = JSON.parse(localStorage.getItem('calculatorData')) || {}; 

    return { ...stock, ...mf, ...calculator }; 
}


// --- PORTFOLIO ANALYSIS LOGIC (Must be defined globally) ---

function analyzePortfolio(data) {
    const { stockInvest, mfInvest, largeCap, midCap, smallCap } = data;
    
    // FIX: Use safe checks for totals to prevent division by zero/NaN errors
    const totalInvestment = (stockInvest || 0) + (mfInvest || 0);
    const totalMF = (largeCap || 0) + (midCap || 0) + (smallCap || 0);
    
    // --- 1. Main Asset Allocation (Stocks vs. MF) ---
    let mainAdvice = "";
    if (totalInvestment > 0) {
        const stockPercent = (stockInvest / totalInvestment) * 100;
        const mfPercent = (mfInvest / totalInvestment) * 100;
        
        if (Math.abs(stockPercent - 50) < 10) {
            mainAdvice = `Your overall portfolio split of Stocks (${stockPercent.toFixed(1)}%) vs. Mutual Funds (${mfPercent.toFixed(1)}%) looks well-balanced and healthy!`;
        } else if (stockPercent > 65) {
            mainAdvice = `You are heavily weighted toward Stocks (${stockPercent.toFixed(1)}%). Consider balancing this by increasing your Mutual Fund allocation to reduce single-stock risk.`;
        } else if (mfPercent > 65) {
            mainAdvice = `You are heavily weighted toward Mutual Funds (${mfPercent.toFixed(1)}%). If you're seeking higher growth, you could strategically increase your direct stock investments.`;
        }
    } else {
        mainAdvice = "Enter your investments to get started with portfolio insights.";
    }

    // --- 2. MF Cap Size Allocation (Large/Mid/Small Cap) ---
    let mfCapAdvice = "";
    if (totalMF > 0) {
        const largeCapPercent = (largeCap / totalMF) * 100;
        const midCapPercent = (midCap / totalMF) * 100;
        const smallCapPercent = (smallCap / totalMF) * 100;

        mfCapAdvice += `Your Mutual Fund allocation is: Large Cap (${largeCapPercent.toFixed(1)}%), Mid Cap (${midCapPercent.toFixed(1)}%), Small Cap (${smallCapPercent.toFixed(1)}%). `;

        if (largeCapPercent < 40) {
             mfCapAdvice += `You might be underweight in Large Cap funds, which typically provide stability.`;
        } else if (smallCapPercent > 35) {
             mfCapAdvice += `You are heavily exposed to Small Cap funds, indicating a highly aggressive, high-risk portfolio. Consider diversifying to Mid and Large Cap funds for stability.`;
        } else if (midCapPercent < 20) {
             mfCapAdvice += `Your Mid Cap exposure seems low. Mid Caps often provide a good balance between growth and risk compared to Small Caps.`;
        } else {
             mfCapAdvice += `This split appears reasonable! A typical aggressive portfolio aims for around 50% Large, 30% Mid, and 20% Small Cap.`;
        }
    } else if (mfInvest > 0) {
        mfCapAdvice = "Please provide the category breakdown for a detailed analysis.";
    }
    
    return { mainAdvice, mfCapAdvice };
}
// --- END PORTFOLIO ANALYSIS LOGIC ---


function renderDashboard() {
    const data = loadData();
    const { stockInvest, mfInvest, pv, rate, years, largeCap, midCap, smallCap } = data;

    // --- CRITICAL FIX 1: Run Portfolio Analysis and check elements exist ---
    const insights = analyzePortfolio(data);
    const mainAssetAdviceElement = document.getElementById('main-asset-advice');
    const mfCapAdviceElement = document.getElementById('mf-cap-advice');

    if (mainAssetAdviceElement) mainAssetAdviceElement.textContent = insights.mainAdvice;
    if (mfCapAdviceElement) mfCapAdviceElement.textContent = insights.mfCapAdvice;
    // --- END CRITICAL FIX 1 ---


    const fv = calculateFutureValue(pv || 0, rate || 0, years || 0);
    const fvOutput = document.getElementById('fv-output');
    if (fvOutput) { fvOutput.textContent = formatRupees(fv); }

    const mainCtx = document.getElementById('main-portfolio-chart');
    if (mainCtx) {
        new Chart(mainCtx.getContext('2d'), { 
            type: 'pie', 
            data: { 
                labels: ['Stocks', 'Mutual Funds'], 
                datasets: [{ data: [stockInvest || 0, mfInvest || 0], backgroundColor: ['#f167e6ff', '#b65dfaff'] }] 
            }, 
            options: { 
                responsive: true, 
                plugins: { 
                    legend: { position: 'top' } 
                } 
            } 
        });
    }

    const mfCtx = document.getElementById('mf-category-chart');
    if (mfCtx) {
        new Chart(mfCtx.getContext('2d'), { 
            type: 'pie', 
            data: { 
                labels: ['Large Cap', 'Mid Cap', 'Small Cap'], 
                datasets: [{ 
                    data: [largeCap || 0, midCap || 0, smallCap || 0], 
                    backgroundColor: ['#ffc107', '#fd7e14', '#dc3545'] 
                }] 
            }, 
            options: { 
                responsive: true, 
                plugins: { 
                    legend: { position: 'top' } 
                } 
            } 
        });
    }
}


document.addEventListener('DOMContentLoaded', () => {
    // Logic for index.html (Stock Prices)
    if (document.getElementById('stock-table-body')) {
        const tbody = document.getElementById('stock-table-body');
        if (tbody.rows.length === 0) {
             tbody.innerHTML = '<tr><td colspan="4">Use the search bar above to look up stock prices.</td></tr>';
        }
    }
    
    // Logic for stock_input.html (Form ID: stock-form)
    if (document.getElementById('stock-form')) {
        const totalInvestInput = document.getElementById('stock-invest');
        const data = JSON.parse(localStorage.getItem('stockData')) || {};
        if (totalInvestInput && data.stockInvest !== undefined) {
             totalInvestInput.value = data.stockInvest;
        }
        loadStockInputs(); 
    }
    
    // Logic for calculator_input.html (Form ID: calculator-form)
    if (document.getElementById('calculator-form')) {
        const data = JSON.parse(localStorage.getItem('calculatorData')) || {};
        if (data.pv) document.getElementById('pv').value = data.pv;
        if (data.rate) document.getElementById('rate').value = data.rate;
        if (data.years) document.getElementById('years').value = data.years;
    }

    // Logic for mf_input.html (Consolidated MF Form)
    if (document.getElementById('mf-category-form')) {
        const data = JSON.parse(localStorage.getItem('mfData')) || {};
        const fields = ['mf-invest', 'largecap', 'midcap', 'smallcap']; 
        fields.forEach(key => {
            const input = document.getElementById(key); 
            if (input && data[key]) input.value = data[key]; 
        });
    }

    // Logic for dashboard.html
    if (document.getElementById('main-portfolio-chart')) {
        renderDashboard();
    }
});