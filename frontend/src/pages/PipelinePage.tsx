// Pipeline page hosting the Kanban pipeline board (T4).

import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { PipelineBoard } from '../components/pipeline/PipelineBoard';
import { CurrencySelector } from '../components/CurrencySelector';
import { useResource } from '../lib/hooks';
import { api } from '../lib/api';
import type { Currency } from '../types';

export function PipelinePage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const displayCurrency = (
        searchParams.get('currency') ?? 'USD'
    ).toUpperCase() as Currency;
    const rates = useResource(() => api.exchangeRates.list(), []);
    return (
        <div className="page">
            <PageHeader
                title="Pipeline"
                subtitle="The deals as cards, one column per stage. Drag to change stage or reorder."
            />
            <CurrencySelector
                value={displayCurrency}
                rates={rates.data?.rates ?? null}
                onChange={(c) => {
                    const params = new URLSearchParams(searchParams);
                    if (c === 'USD') params.delete('currency');
                    else params.set('currency', c);
                    setSearchParams(params, { replace: true });
                }}
            />
            <PipelineBoard displayCurrency={displayCurrency} />
        </div>
    );
}
