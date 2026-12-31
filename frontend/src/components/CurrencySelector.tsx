import type { Currency, ExchangeRate } from '../types';

interface CurrencySelectorProps {
    value: Currency;
    rates: ExchangeRate[] | null;
    onChange: (currency: Currency) => void;
}

export function CurrencySelector({
    value,
    rates,
    onChange,
}: CurrencySelectorProps) {
    const rated: Currency[] = rates
        ? (['USD', 'EUR', 'CHF', 'GBP'] as Currency[]).filter((c) => {
              const r = rates.find((x) => x.currency === c);
              return c === 'USD' || (r && r.rate !== null);
          })
        : ['USD'];
    const options = rated.includes(value) ? rated : ['USD', ...rated];
    return (
        <label className="currency-selector">
            Display currency{' '}
            <select
                className="currency-select"
                aria-label="Display currency"
                value={value}
                onChange={(e) => onChange(e.target.value as Currency)}
            >
                {options.map((c) => (
                    <option key={c} value={c}>
                        {c}
                    </option>
                ))}
            </select>
        </label>
    );
}
