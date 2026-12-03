import { annuity, charging, estimate, freight, initialInputs, sizing, wiredUsefulTariff } from './freightEconomy';

const pilotInput = { ...initialInputs, manualGrid: 480 };
const config = sizing(pilotInput);
const installation = estimate(config);
const service = charging(pilotInput, config);
const pilotTrucks = 20;

export const chainPilot = {
  visits: service.served,
  trucks: pilotTrucks,
  gridKW: config.inputKW,
  places: installation.places,
  annualKWh: Math.round(service.terminalEnergyKWh),
  operatorCapex: installation.capex,
  equipmentBudget: installation.modules + installation.cabinets + installation.inverters + pilotTrucks * freight.equipment.receiver,
  operatorAnnual: installation.maintenance + installation.otherAnnual,
};

export type ChargingAlternative = 'new' | 'existing' | 'public';

export type ChainInputs = {
  alternative: ChargingAlternative;
  gridRate: number;
  hybridRate: number;
  wiredCapex: number;
  wiredMaintenance: number;
  freedMinutes: number;
  productivePercent: number;
  marginPerHour: number;
  equipmentMargin: number;
  licence: number;
  royalty: number;
  developerInvestment: number;
  developerAnnual: number;
};

export const initialChain: ChainInputs = {
  alternative: 'new',
  gridRate: 8.89,
  hybridRate: 14.3,
  wiredCapex: 3 * (2_200_000 + 480_000) + installation.connection + installation.design,
  wiredMaintenance: 450_000,
  freedMinutes: 25,
  productivePercent: 100,
  marginPerHour: 400,
  equipmentMargin: 0,
  licence: 0,
  royalty: 0,
  developerInvestment: 0,
  developerAnnual: 0,
};

export function evaluateChain(input: ChainInputs) {
  const { annualKWh, trucks, operatorCapex, operatorAnnual } = chainPilot;
  const receiverCapex = trucks * freight.equipment.receiver;
  const wiredCapex = input.alternative === 'new' ? input.wiredCapex : 0;
  const comparisonAnnual = input.alternative === 'public'
    ? annualKWh * wiredUsefulTariff
    : annualKWh / freight.wiredEfficiency * input.gridRate + input.wiredMaintenance;

  const freedHours = annualKWh / freight.targetKWh * input.freedMinutes / 60;
  const loadedHours = freedHours * input.productivePercent / 100;
  const extraMargin = loadedHours * input.marginPerHour;
  const operatorEnergy = annualKWh / freight.wirelessEfficiency * input.gridRate;
  const chargingRevenue = annualKWh * input.hybridRate;
  const royalties = annualKWh * input.royalty;

  const developerCash = royalties - input.developerAnnual;
  const operatorCash = chargingRevenue - operatorEnergy - operatorAnnual - royalties;
  const carrierCash = comparisonAnnual - chargingRevenue + extraMargin;

  const developerNPV = input.equipmentMargin + input.licence - input.developerInvestment + developerCash * annuity;
  const operatorNPV = -operatorCapex - input.licence + operatorCash * annuity;
  const carrierNPV = wiredCapex - receiverCapex + carrierCash * annuity;
  const totalNPV = developerNPV + operatorNPV + carrierNPV;

  return {
    developerNPV, operatorNPV, carrierNPV, totalNPV, developerCash, operatorCash, carrierCash,
    carrierNPVPerTruck: carrierNPV / trucks,
    receiverCapex, wiredCapex, comparisonAnnual, operatorEnergy, chargingRevenue,
    extraMargin, freedHours, loadedHours, royalties,
  };
}
