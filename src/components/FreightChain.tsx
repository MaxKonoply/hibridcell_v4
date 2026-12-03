import { useState } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { annuity, freight } from '../models/freightEconomy';
import { chainPilot, evaluateChain, initialChain, type ChainInputs, type ChargingAlternative } from '../models/freightChain';
import { NumberInput } from './Controls';
import { FreightFormula } from './FreightFormula';
import { million, num, rub } from './freightFormulas';

const alternatives: { id: ChargingAlternative; label: string }[] = [
  { id: 'new', label: 'Новая проводная станция' },
  { id: 'existing', label: 'Действующая станция' },
  { id: 'public', label: 'Публичная зарядка' },
];

type NumericKey = Exclude<keyof ChainInputs, 'alternative'>;
type Field = {
  key: NumericKey;
  label: string;
  unit: string;
  max: number;
  step?: number;
  scale?: number;
};

const operatingFields: Field[] = [
  { key: 'hybridRate', label: 'Тариф HybridCell', unit: '₽/кВт·ч', max: 100, step: 0.1 },
  { key: 'gridRate', label: 'Покупка энергии из сети', unit: '₽/кВт·ч', max: 100, step: 0.01 },
  { key: 'freedMinutes', label: 'Чистая экономия времени на 50 кВт·ч', unit: 'мин', max: 120, step: 0.5 },
  { key: 'productivePercent', label: 'Доля времени, занятого заказами', unit: '%', max: 100 },
];
const wiredCapexField: Field = { key: 'wiredCapex', label: 'Вложения в проводную станцию', unit: 'млн ₽', max: 100, step: 0.01, scale: 1e6 };
const wiredMaintenanceField: Field = { key: 'wiredMaintenance', label: 'Обслуживание проводной станции', unit: 'тыс. ₽/год', max: 10_000, scale: 1000 };
const developerFields: Field[] = [
  { key: 'equipmentMargin', label: 'Маржа от поставки, включённая в сметы', unit: 'тыс. ₽', max: chainPilot.equipmentBudget / 1000, scale: 1000 },
  { key: 'licence', label: 'Разовый платёж от оператора', unit: 'тыс. ₽', max: 100_000, scale: 1000 },
  { key: 'royalty', label: 'Платёж за переданную энергию', unit: '₽/кВт·ч', max: 100, step: 0.01 },
  { key: 'developerInvestment', label: 'Вложения разработчика', unit: 'тыс. ₽', max: 100_000, scale: 1000 },
  { key: 'developerAnnual', label: 'Расходы разработчика на поддержку', unit: 'тыс. ₽/год', max: 10_000, scale: 1000 },
];

export function FreightChain() {
  const [input, setInput] = useState(initialChain);
  const x = evaluateChain(input);
  const update = <Key extends keyof ChainInputs>(key: Key, value: ChainInputs[Key]) =>
    setInput(previous => ({ ...previous, [key]: value }));

  const numeric = ({ key, label, unit, max, step = 1, scale = 1 }: Field) =>
    <NumberInput key={key} label={label} unit={unit} max={max} step={step} value={input[key] / scale}
      onChange={value => update(key, value * scale)}/>;

  const figures = [
    {
      label: 'Разработчик HybridCell',
      value: x.developerNPV,
      caption: 'Оборудование, лицензия и поддержка пилота',
      formula: [
        `NPV = маржа от поставки + платёж за лицензию − вложения разработчика + (годовые платежи за энергию − поддержка) × ${num(annuity, 4)}.`,
        `${rub(input.equipmentMargin)} + ${rub(input.licence)} − ${rub(input.developerInvestment)} + (${rub(x.royalties)} − ${rub(input.developerAnnual)}) × ${num(annuity, 4)} = ${rub(x.developerNPV)}.`,
      ],
    },
    {
      label: 'Оператор терминала',
      value: x.operatorNPV,
      caption: 'Инфраструктура и продажа зарядки',
      formula: [
        `Выручка за год = ${num(chainPilot.annualKWh)} кВт·ч × ${num(input.hybridRate, 2)} ₽/кВт·ч = ${rub(x.chargingRevenue)}.`,
        `Из выручки вычитаются энергия из сети (${rub(x.operatorEnergy)}), эксплуатация (${rub(chainPilot.operatorAnnual)}) и платёж разработчику (${rub(x.royalties)}).`,
        `NPV = −(${rub(chainPilot.operatorCapex)} + ${rub(input.licence)}) + (${rub(x.operatorCash)}) × ${num(annuity, 4)} = ${rub(x.operatorNPV)}.`,
      ],
    },
    {
      label: 'Перевозчик',
      value: x.carrierNPV,
      caption: `${rub(x.carrierNPVPerTruck)} на тягач · парк из ${chainPilot.trucks} машин`,
      formula: [
        `NPV перевозчика измеряется относительно выбранной альтернативы. Он включает её избегаемые вложения и расходы, приёмники, платежи оператору и прибыль от заказов.`,
        `Годовой эффект = ${rub(x.comparisonAnnual)} − ${rub(x.chargingRevenue)} + ${rub(x.extraMargin)} = ${rub(x.carrierCash)}.`,
        `${num(x.loadedHours, 1)} продуктивных ч/год × ${rub(input.marginPerHour)}/ч = ${rub(x.extraMargin)}. Время определяется по разнице между целыми сменами.`,
        `NPV = ${rub(x.wiredCapex)} − ${rub(x.receiverCapex)} + (${rub(x.carrierCash)}) × ${num(annuity, 4)} = ${rub(x.carrierNPV)}.`,
      ],
    },
  ];

  return <section className="panel content-panel fe-chain" aria-labelledby="freight-chain-title">
    <header className="fe-overview-head">
      <div>
        <h2 id="freight-chain-title">NPV трёх участников</h2>
        <p>Пилот в Селятино · {chainPilot.trucks} тягачей · {chainPilot.visits} визитов в сутки · {chainPilot.places} мест · {chainPilot.gridKW} кВт на зарядку</p>
      </div>
      <button type="button" className="fe-reset" onClick={() => setInput(initialChain)}><RotateCcw size={14} aria-hidden="true"/> Сбросить пилот</button>
    </header>

    <div className="fe-chain-choice fe-presets" role="group" aria-label="Альтернатива HybridCell">
      {alternatives.map(({ id, label }) => <button key={id} type="button" aria-pressed={input.alternative === id}
        onClick={() => update('alternative', id)}>{label}</button>)}
    </div>

    <dl className="fe-chain-kpis" aria-live="polite">
      {figures.map(({ label, value, caption, formula }) => <div key={label} className="fe-kpi">
        <dt className="fe-kpi-label">{label}
          <FreightFormula label={'NPV участника «' + label + '»'}>
            <p>{freight.years} лет при ставке дисконтирования {num(freight.discount * 100)}%.</p>
            {formula.map(line => <p key={line}>{line}</p>)}
          </FreightFormula>
        </dt>
        <dd data-tone={value > 0 ? 'gain' : value < 0 ? 'loss' : undefined}><strong>{million(value)}</strong></dd>
        <dd className="fe-chain-caption">{caption}</dd>
      </div>)}
    </dl>

    <div className="fe-chain-total">
      <span>Суммарный NPV <strong>{million(x.totalNPV)}</strong></span>
      <span>{num(chainPilot.annualKWh)} кВт·ч/год на батареях · {num(input.hybridRate, 2)} ₽/кВт·ч · {num(input.marginPerHour)} ₽/продуктивный час</span>
      <FreightFormula label="Суммарный NPV трёх участников">
        <p>Сумма NPV разработчика, оператора и перевозчика. Внутренние платежи отражаются расходом одной стороны и поступлением другой.</p>
        <p>{rub(x.developerNPV)} + ({rub(x.operatorNPV)}) + ({rub(x.carrierNPV)}) = {rub(x.totalNPV)}.</p>
      </FreightFormula>
    </div>

    <details className="fe-disclosure fe-chain-settings">
      <summary>Допущения и платежи<ChevronDown size={17} aria-hidden="true"/></summary>
      <div className="fe-chain-fields">
        <div>
          <h3>Зарядка и заказы</h3>
          <p>Исходный сценарий предполагает 25 минут экономии и полную загрузку этого времени заказами. Проверка требует данных за полную смену.</p>
          <div className="fe-chain-choice fe-presets" role="group" aria-label="Прибыль за продуктивный час">
            {[400, 1000].map(rate => <button key={rate} type="button" aria-pressed={input.marginPerHour === rate}
              onClick={() => update('marginPerHour', rate)}>{num(rate)} ₽/ч</button>)}
          </div>
          {numeric({ key: 'marginPerHour', label: 'Прибыль от заказа за продуктивный час', unit: '₽/ч', max: 10_000 })}
          {operatingFields.map(numeric)}
          {input.alternative === 'new' && numeric(wiredCapexField)}
          {input.alternative !== 'public' && numeric(wiredMaintenanceField)}
        </div>
        <div>
          <h3>Экономика разработчика</h3>
          <p>Укажите маржу после затрат на поставку и расходы, относящиеся к одному пилоту. Маржа от оборудования уже оплачена в сметах оператора и перевозчика. Разовый платёж и платёж за кВт·ч идут сверх сметы и уменьшают NPV оператора.</p>
          {developerFields.map(numeric)}
        </div>
      </div>
    </details>
  </section>;
}
