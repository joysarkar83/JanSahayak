import { ArrowUpRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { Card, Chip, DotNumber } from './ui/index.js';

export default function SchemeCardList({ cards = [], selectedSchemeId = null, onSelect }) {
  return (
    <div className="mt-4 space-y-3">
      {cards.map((card, idx) => {
        const isSelected = selectedSchemeId === card.scheme.id;
        return (
          <motion.div
            key={card.scheme.id}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: idx * 0.06, ease: 'easeOut' }}
            whileHover={{ y: -3 }}
            className="relative ps-5"
          >
            {/* Thin 1px connector line & node dot */}
            <span
              aria-hidden="true"
              className={`absolute start-1.5 top-7 w-2.5 h-2.5 rounded-full border transition-colors ${
                isSelected ? 'bg-accent border-accent' : 'bg-surface border-border'
              }`}
            />
            <span
              aria-hidden="true"
              className={`absolute start-4 top-8 w-2 h-px transition-colors ${
                isSelected ? 'bg-accent' : 'bg-border'
              }`}
            />

            <button
              type="button"
              onClick={() => onSelect(idx)}
              className="w-full text-start group focus:outline-none"
            >
              <Card
                className={`p-5 transition-colors duration-150 ${
                  isSelected ? 'border-ink' : 'hover:border-ink/40'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <DotNumber value={`0${idx + 1}`} className="text-sm text-muted shrink-0" />
                    <h3 className="font-display uppercase text-base sm:text-lg text-ink leading-snug">
                      {card.scheme.name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Chip tone="success">{card.score} match</Chip>
                    <ArrowUpRight className="w-4 h-4 text-muted group-hover:text-ink transition-colors" />
                  </div>
                </div>

                <p className="text-xs text-muted mt-1.5">
                  {card.scheme.requiredDocs?.length || 0} documents · {card.scheme.portalUrl?.replace(/^https?:\/\//, '')}
                </p>

                <p className="text-base text-ink/90 mt-2.5 leading-relaxed">{card.reason}</p>
              </Card>
            </button>
          </motion.div>
        );
      })}
    </div>
  );
}
