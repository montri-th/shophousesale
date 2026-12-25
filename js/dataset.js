/**
 * CityMETER · Shophouse for Sale — what belongs to this dataset. Everything else in js/ is the code of the demo kind (a
 * register of listings by district, carried from CityMETER · Office) and reads its words from here.
 */

/**
 * Identity and vocabulary. `key` is the dataset's name in the address (`d=`), a proposal until the dataset registry
 * declares it. The words name what a row is — a listing, never a building — and what an amount is: the amount a listing
 * asks, never a contract, a transaction or a valuation. `price…` is the whole amount of a listing; `perUnit…` and
 * `unitPrice…` the amount divided by the units (คูหา) it is asked for, the measure every area and listing is compared by.
 */
export const DATASET = Object.freeze({
  key: "shophouseSale",
  nameEn: "Shophouse for Sale",
  nameTh: "อาคารพาณิชย์เสนอขาย",
  offer: "sale",
  registryId: "research.TH.shophouse_for_sale",
  repository: "https://github.com/montri-th/shophousesale",
  nounTh: "ประกาศขาย",
  nounEn: "sale listing",
  nounEnPlural: "sale listings",
  priceTh: "ราคาที่ขอ",
  priceEn: "asking price",
  priceShortTh: "ราคา",
  priceShortEn: "Price",
  priceUnitTh: "บาท",
  priceUnitEn: "THB",
  pricePerTh: "",
  pricePerEn: "",
  perUnitTh: "บาท/คูหา",
  perUnitEn: "THB per unit",
  unitPriceTh: "ราคาที่ขอต่อคูหา",
  unitPriceEn: "asking price per unit",
  medianTh: "ค่ากลางราคาที่ขอต่อคูหา",
  medianEn: "median asking price per unit",
  otherPriceTh: "ค่าเช่าที่ขอ",
  otherPriceEn: "asking rent",
  otherUnitTh: "บาท/เดือน",
  otherUnitEn: "THB/month",
  signTh: "ป้ายขาย",
  signEn: "for-sale sign",
  questionTh: "อาคารพาณิชย์ประกาศขายแต่ละเมือง ขอราคาเท่าไรต่อคูหา",
  questionEn: "What price per unit do shophouse listings ask, town by town?",
});

/**
 * The area context the overview and a district read from CityMETER · Administrative Area (js/trend-view.js): people in
 * the civil register, by month. Context for the area — never a number of tenants, buyers or customers.
 */
export const CONTEXT = Object.freeze({"kind": "pack", "measure": "population", "th": "คนในทะเบียนราษฎร", "en": "People in the civil register", "sourceTh": "ทะเบียนราษฎร (CityMETER production)", "sourceEn": "civil register (CityMETER production)", "path": "../administrativearea/data/trend/population-pack/<CODE>.json"});
