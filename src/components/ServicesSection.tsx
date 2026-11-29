import React from 'react';
import { FadeIn } from './FadeIn';
import { EditableSlot } from './EditableSlot';
import { computeTypographyStyle, resolveLayoutBox } from '../lib/layoutRegistry';
import type {
  EditTarget,
  ElementLayoutBox,
  LayoutBreakpoint,
  ResponsiveElementLayout,
  ServiceItem,
} from '../types/portfolio';

interface ServicesSectionProps {
  services: ServiceItem[];
  heading?: string;
  layouts?: Record<string, ResponsiveElementLayout>;
  activeBreakpoint: LayoutBreakpoint;
  editMode?: boolean;
  selectedTarget?: EditTarget | null;
  onSelectTarget?: (target: EditTarget) => void;
  onCommitLayout?: (elementId: string, nextBox: ElementLayoutBox) => void;
  onLivePreviewBox?: (
    elementId: string,
    liveBox: ElementLayoutBox | null
  ) => void;
}

export const ServicesSection: React.FC<ServicesSectionProps> = ({
  services,
  heading,
  layouts,
  activeBreakpoint,
  editMode = false,
  selectedTarget = null,
  onSelectTarget,
  onCommitLayout,
  onLivePreviewBox,
}) => {
  const select = (target: EditTarget) => onSelectTarget?.(target);
  const headingBox = resolveLayoutBox(
    layouts,
    'services-heading',
    activeBreakpoint
  );

  return (
    <section
      id="services"
      className="bg-[var(--theme-bg)] text-[var(--theme-ink)] rounded-t-[40px] sm:rounded-t-[50px] md:rounded-t-[60px] px-5 sm:px-8 md:px-10 py-20 sm:py-24 md:py-32 transition-colors duration-250"
      style={{ overflowX: 'clip' }}
    >
      <FadeIn delay={0} y={40}>
        <EditableSlot
          active={editMode}
          selected={selectedTarget?.kind === 'services-heading'}
          elementId="services-heading"
          layoutBox={headingBox}
          label="Services Heading"
          onSelect={() => select({ kind: 'services-heading' })}
          onCommitLayout={onCommitLayout}
          onLivePreviewBox={onLivePreviewBox}
          className="max-w-4xl mx-auto mb-16 sm:mb-20 md:mb-28"
        >
          <h2
            className="text-[var(--theme-ink)] font-black uppercase text-center leading-none tracking-tight"
            style={{
              fontSize: headingBox.fontSizePx
                ? `${headingBox.fontSizePx}px`
                : 'clamp(3rem, 12vw, 160px)',
              ...computeTypographyStyle(headingBox),
            }}
          >
            {heading?.trim() || 'Services'}
          </h2>
        </EditableSlot>
      </FadeIn>

      <div className="max-w-5xl mx-auto flex flex-col gap-2">
        {services.map((service, i) => {
          const svcId = `service:${service.id}`;
          const svcBox = resolveLayoutBox(layouts, svcId, activeBreakpoint);
          return (
            <FadeIn key={service.id || service.number} delay={i * 0.1} y={24}>
              <EditableSlot
                active={editMode}
                selected={
                  selectedTarget?.kind === 'service' &&
                  selectedTarget.itemId === service.id
                }
                elementId={svcId}
                layoutBox={svcBox}
                label={`Service ${service.number}`}
                onSelect={() =>
                  select({ kind: 'service', itemId: service.id })
                }
                onCommitLayout={onCommitLayout}
                onLivePreviewBox={onLivePreviewBox}
              >
                <div
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-6 sm:gap-10 py-8 sm:py-10 md:py-12 ${
                    i < services.length - 1
                      ? 'border-b border-[var(--theme-border)]'
                      : ''
                  }`}
                >
                  <span
                    className="font-black leading-none text-[var(--theme-ink)] tabular-nums shrink-0"
                    style={{ fontSize: 'clamp(3rem, 10vw, 140px)' }}
                  >
                    {service.number}
                  </span>

                  <div
                    className="flex flex-col gap-2 sm:gap-3 flex-1 sm:max-w-2xl"
                    style={computeTypographyStyle(svcBox)}
                  >
                    <h3
                      className="font-medium uppercase text-[var(--theme-ink)] leading-tight tracking-tight"
                      style={{
                        fontSize: svcBox.fontSizePx
                          ? `${Math.round(svcBox.fontSizePx * 1.35)}px`
                          : 'clamp(1rem, 2.2vw, 2.1rem)',
                      }}
                    >
                      {service.name}
                    </h3>
                    <p
                      className="font-light leading-relaxed max-w-2xl text-[var(--theme-muted)]"
                      style={{
                        fontSize: svcBox.fontSizePx
                          ? `${svcBox.fontSizePx}px`
                          : 'clamp(0.85rem, 1.6vw, 1.25rem)',
                        lineHeight: svcBox.lineHeight,
                        letterSpacing:
                          typeof svcBox.letterSpacingEm === 'number'
                            ? `${svcBox.letterSpacingEm}em`
                            : undefined,
                        textAlign: svcBox.textAlign,
                      }}
                    >
                      {service.description}
                    </p>
                  </div>
                </div>
              </EditableSlot>
            </FadeIn>
          );
        })}
      </div>
    </section>
  );
};
