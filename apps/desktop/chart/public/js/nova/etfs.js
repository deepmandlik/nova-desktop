// Funds that trade like a stock (ETFs), by what they hold. Each line is "ticker|name"; every one was
// checked against live prices on 25 December 2026. The Markets panel filters by the headings.
const list = (kinds, end = '') => Object.entries(kinds).flatMap(([sector, text]) => text.trim().split('\n').map((l) => {
  const [s, name] = l.trim().split('|');
  return { full: `YAHOO:${s}${end}`, name, sector };
}));

export const INDIA_ETFS = list({
  'Indian indices': `NIFTYBEES|Nifty 50 (Nippon)
    SBINIFTY50|Nifty 50 (SBI)
    NIFTYIETF|Nifty 50 (ICICI)
    HDFCNIFTY|Nifty 50 (HDFC)
    SENSEXIETF|Sensex (ICICI)
    HDFCSENSEX|Sensex (HDFC)
    JUNIORBEES|Nifty Next 50 (Nippon)
    NEXT50IETF|Nifty Next 50 (ICICI)
    SBINEXT50|Nifty Next 50 (SBI)
    NIF100BEES|Nifty 100 (Nippon)
    TOP100CASE|Nifty 100 (Zerodha)
    GROWWN200|Nifty 200 (Groww)
    MONIFTY500|Nifty 500 (Motilal Oswal)
    BSE500IETF|BSE 500 (ICICI)
    MSCIINDIA|MSCI India (Kotak)
    EQUAL50ADD|Nifty 50 equal weight (DSP)
    NIFTY100EW|Nifty 100 equal weight (Kotak)
    TOP10ADD|Nifty top 10 (DSP)
    MULTICAP|Large, mid and small mix (Mirae)`,
  'Mid and small companies': `MID150BEES|Nifty Midcap 150 (Nippon)
    MIDCAPIETF|Nifty Midcap 150 (ICICI)
    HDFCMID150|Nifty Midcap 150 (HDFC)
    MIDCAP|Nifty Midcap 50 (Kotak)
    MIDSELIETF|BSE Midcap Select (ICICI)
    HDFCSML250|Nifty Smallcap 250 (HDFC)
    MOSMALL250|Nifty Smallcap 250 (Motilal Oswal)
    SMALLCAP|Smallcap momentum and quality (Mirae)
    MIDSMALL|Mid and smallcap momentum and quality (Mirae)`,
  'Banks and finance': `BANKBEES|Bank Nifty (Nippon)
    SBIBANKNIF|Bank Nifty (SBI)
    BANKIETF|Bank Nifty (ICICI)
    HDFCNIFBAN|Bank Nifty (HDFC)
    PSUBNKBEES|Government banks (Nippon)
    PSUBANK|Government banks (Kotak)
    PVTBANIETF|Private banks (ICICI)
    HDFCPVTBAN|Private banks (HDFC)
    BFSI|Financial services (Mirae)
    FINIETF|Financial services without banks (ICICI)
    MOCAPITAL|Capital markets (Motilal Oswal)`,
  'Sectors and themes': `ITBEES|IT (Nippon)
    ITIETF|IT (ICICI)
    PHARMABEES|Pharma (Nippon)
    HEALTHIETF|Healthcare (ICICI)
    AUTOBEES|Cars and bikes (Nippon)
    AUTOIETF|Cars and bikes (ICICI)
    FMCGIETF|Everyday goods, FMCG (ICICI)
    CONSUMBEES|Consumption (Nippon)
    METALIETF|Metals (ICICI)
    METAL|Metals (Mirae)
    ENERGY|Energy (Mirae)
    OILIETF|Oil and gas (ICICI)
    GROWWPOWER|Power (Groww)
    MOREALTY|Real estate (Motilal Oswal)
    INFRABEES|Infrastructure (Nippon)
    COMMOIETF|Commodity companies (ICICI)
    CHEMICAL|Chemicals (Kotak)
    MODEFENCE|Defence (Motilal Oswal)
    GROWWRAIL|Railways (Groww)
    MAKEINDIA|Manufacturing (Mirae)
    EVINDIA|Electric and new-age cars (Mirae)
    TNIDETF|Digital India (Tata)
    INTERNET|Internet companies (Mirae)
    MOTOUR|Tourism (Motilal Oswal)
    SELECTIPO|Recent share listings (Mirae)
    CPSEETF|Government companies, CPSE
    ICICIB22|Bharat 22 (ICICI)
    MNC|Global companies in India (Kotak)
    SHARIABEES|Shariah (Nippon)
    ESG|Responsible companies, ESG (Mirae)`,
  'Value': `HDFCVALUE|Nifty50 Value 20 (HDFC)
    NV20BEES|Nifty50 Value 20 (Nippon)
    NV20IETF|Nifty50 Value 20 (ICICI)
    VAL30IETF|Value 30 (ICICI)
    VALUE|Value (Mirae)
    MOVALUE|BSE Enhanced Value (Motilal Oswal)`,
  'Growth and momentum': `HDFCGROWTH|Growth sectors (HDFC)
    MOM30IETF|Momentum 30 (ICICI)
    HDFCMOMENT|Momentum 30 (HDFC)
    MOMOMENTUM|Momentum 30 (Motilal Oswal)
    MOMENTUM50|Nifty 500 Momentum 50 (Motilal Oswal)
    ALPHA|Alpha 50 (Kotak)
    ALPHAETF|Alpha (Mirae)
    ALPL30IETF|Alpha, low swings 30 (ICICI)`,
  'Quality, low swings, dividends': `HDFCQUAL|Quality 30 (HDFC)
    QUAL30IETF|Quality 30 (ICICI)
    MOQUALITY|Quality (Motilal Oswal)
    SBIQUALITY|Quality (SBI)
    LOWVOLIETF|Low swings 30 (ICICI)
    HDFCLOWVOL|Low swings 30 (HDFC)
    MOLOWVOL|Low swings (Motilal Oswal)
    DIVOPPBEES|Dividend payers (Nippon)`,
  'Gold and silver': `GOLDBEES|Gold (Nippon)
    SBIGOLD|Gold (SBI)
    HDFCGOLD|Gold (HDFC)
    GOLDIETF|Gold (ICICI)
    GOLD1|Gold (Kotak)
    TATAGOLD|Gold (Tata)
    GOLDCASE|Gold (Zerodha)
    SILVERBEES|Silver (Nippon)
    SBISILVER|Silver (SBI)
    HDFCSILVER|Silver (HDFC)
    SILVERIETF|Silver (ICICI)
    SILVER1|Silver (Kotak)
    TATSILV|Silver (Tata)
    SILVERCASE|Silver (Zerodha)`,
  'Foreign, bought in rupees': `MON100|Nasdaq 100 (Motilal Oswal)
    MONQ50|Nasdaq next 50 (Motilal Oswal)
    MASPTOP50|S&P 500 top 50 (Mirae)
    MAFANG|Big US tech, FANG+ (Mirae)
    HNGSNGBEES|Hong Kong, Hang Seng (Nippon)
    MAHKTECH|Hong Kong tech (Mirae)`,
  'Cash and bonds': `LIQUIDBEES|Cash, overnight (Nippon)
    LIQUIDCASE|Cash, overnight (Zerodha)
    GILT5YBEES|Government bonds, 5 years (Nippon)
    SBI10YGILT|Government bonds, 10 years (SBI)
    LTGILTBEES|Government bonds, long (Nippon)
    EBBETF0430|Bharat Bond, April 2030
    EBBETF0431|Bharat Bond, April 2031
    EBBETF0433|Bharat Bond, April 2033`,
}, '.NS');

export const WORLD_ETFS = list({
  'US indices': `SPY|S&P 500
    VOO|S&P 500 (Vanguard)
    IVV|S&P 500 (iShares)
    QQQ|Nasdaq 100
    DIA|Dow Jones 30
    VTI|All US stocks
    RSP|S&P 500 equal weight
    MAGS|Seven biggest US tech companies
    IJH|US mid companies
    VO|US mid companies (Vanguard)
    IWM|US small companies, Russell 2000
    IJR|US small companies, S&P 600`,
  'US value': `VTV|Large value (Vanguard)
    IWD|Large value, Russell 1000
    IVE|S&P 500 value
    SCHV|Large value (Schwab)
    VOE|Mid value
    VBR|Small value
    AVUV|Small value (Avantis)
    VLUE|Value factor
    COWZ|Strong cash flow`,
  'US growth': `VUG|Large growth (Vanguard)
    IWF|Large growth, Russell 1000
    SCHG|Large growth (Schwab)
    IVW|S&P 500 growth
    MGK|Biggest growth companies
    VOT|Mid growth
    VBK|Small growth
    IWO|Small growth, Russell 2000
    ARKK|New technology (ARK)`,
  'US momentum, quality, low swings': `MTUM|Momentum
    SPMO|S&P 500 momentum
    QUAL|Quality
    SPHQ|S&P 500 quality
    MOAT|Companies that are hard to copy
    USMV|Low swings
    SPLV|S&P 500 low swings`,
  'US dividends': `SCHD|Steady dividend payers
    VYM|High dividends
    VIG|Growing dividends
    DGRO|Growing dividends (iShares)
    NOBL|25 years of rising dividends
    HDV|High dividends (iShares)
    JEPI|Monthly income (JPMorgan)
    JEPQ|Monthly income, Nasdaq (JPMorgan)`,
  'US sectors': `XLK|Technology
    XLF|Financials
    XLV|Health care
    XLY|Consumer, wants
    XLP|Consumer, needs
    XLE|Energy
    XLI|Industrials
    XLB|Materials
    XLU|Utilities
    XLC|Communication
    XLRE|Real estate
    VNQ|Real estate (Vanguard)`,
  'US industries and themes': `SMH|Chip makers
    SOXX|Chip makers (iShares)
    IGV|Software
    CIBR|Cybersecurity
    SKYY|Cloud
    AIQ|Artificial intelligence
    BOTZ|Robots and AI
    XBI|Biotech
    IBB|Large biotech
    IHI|Medical devices
    KRE|Regional banks
    KBE|Banks
    ITA|Aerospace and defence
    ITB|Home builders
    XRT|Shops
    JETS|Airlines
    IYT|Transport
    PAVE|Infrastructure
    XOP|Oil and gas producers
    OIH|Oil services
    ICLN|Clean energy
    TAN|Solar
    LIT|Lithium and batteries
    DRIV|Electric and self-driving cars
    URA|Uranium
    NLR|Nuclear power
    GRID|Power grid
    PHO|Water`,
  'World and regions': `VT|The whole world
    ACWI|The whole world (iShares)
    VXUS|World without the US
    VEA|Rich countries without the US
    EFA|Europe, Australia, Asia
    VWO|Emerging markets
    EEM|Emerging markets (iShares)
    EMXC|Emerging markets without China
    VGK|Europe
    FEZ|Europe's 50 biggest
    AAXJ|Asia without Japan
    ILF|Latin America`,
  'Single countries': `INDA|India
    EPI|India, profitable companies
    SMIN|India, small companies
    FXI|China, large companies
    MCHI|China
    KWEB|China internet
    EWH|Hong Kong
    EWT|Taiwan
    EWY|South Korea
    EWJ|Japan
    DXJ|Japan, without currency swings
    EWS|Singapore
    EIDO|Indonesia
    THD|Thailand
    VNM|Vietnam
    EWA|Australia
    EWG|Germany
    EWU|United Kingdom
    EWQ|France
    EWI|Italy
    EWP|Spain
    EWL|Switzerland
    EWN|Netherlands
    EWD|Sweden
    EPOL|Poland
    GREK|Greece
    TUR|Turkey
    KSA|Saudi Arabia
    EZA|South Africa
    EWZ|Brazil
    EWW|Mexico
    EWC|Canada
    ARGT|Argentina`,
  'Gold, silver, metals': `GLD|Gold
    IAU|Gold (iShares)
    GLDM|Gold, low cost
    SLV|Silver
    SIVR|Silver (abrdn)
    PPLT|Platinum
    PALL|Palladium
    CPER|Copper
    GDX|Gold miners
    GDXJ|Small gold miners
    SIL|Silver miners
    COPX|Copper miners
    XME|Metals and mining`,
  'Oil, gas, crops': `USO|Crude oil
    BNO|Brent oil
    UNG|Natural gas
    DBC|Mixed commodities
    DBA|Farm goods
    CORN|Corn
    WEAT|Wheat
    SOYB|Soybeans`,
  'Bonds and cash': `BND|All US bonds
    TLT|US government, 20+ years
    IEF|US government, 7 to 10 years
    SHY|US government, 1 to 3 years
    SGOV|US government, under 3 months
    TIP|Protected from inflation
    LQD|Strong companies
    HYG|Riskier companies, high yield
    EMB|Emerging market governments
    BNDX|World bonds without the US`,
  'Crypto': `IBIT|Bitcoin (iShares)
    FBTC|Bitcoin (Fidelity)
    ETHA|Ethereum (iShares)`,
  'Borrowed money, high risk': `TQQQ|Nasdaq 100, 3 times a day's move
    SQQQ|Against Nasdaq 100, 3 times
    UPRO|S&P 500, 3 times
    SH|Against S&P 500
    SOXL|Chip makers, 3 times
    SOXS|Against chip makers, 3 times`,
});
