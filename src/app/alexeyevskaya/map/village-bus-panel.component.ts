import { ChangeDetectionStrategy, Component, computed, inject, input, model, output, signal } from '@angular/core';
import { AdminModeService } from '../data/admin-mode.service';
import {
  BusFilterTab,
  BusItemKind,
  VillageBusItem,
  VillageBusService,
} from '../data/village-bus.service';
import { VillagePlaceEntry } from '../data/village-places.catalog';

@Component({
  selector: 'app-village-bus-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './village-bus-panel.component.html',
})
export class VillageBusPanelComponent {
  private readonly busSvc = inject(VillageBusService);
  readonly admin = inject(AdminModeService);

  readonly items = input.required<readonly VillageBusItem[]>();
  readonly places = input<readonly VillagePlaceEntry[]>([]);
  readonly isDark = input(false);

  readonly selectItem = output<VillageBusItem>();

  readonly expanded = model(false);
  readonly activeTab = signal<BusFilterTab>('all');
  readonly composeOpen = signal(false);

  readonly draftKind = signal<BusItemKind>('MESSAGE');
  readonly draftTitle = signal('');
  readonly draftBody = signal('');
  readonly draftPlaceId = signal('');
  readonly draftAuthor = signal('');

  readonly filteredItems = computed(() => this.busSvc.filterItems(this.items(), this.activeTab()));
  readonly pinnedCount = computed(
    () => this.items().filter((i) => i.isPinned || i.kind === 'ALERT').length,
  );
  readonly hasActiveAlert = computed(() => this.items().some((i) => i.kind === 'ALERT'));
  readonly headlineItem = computed<VillageBusItem | null>(() => this.items()[0] ?? null);

  readonly attachablePlaces = computed(() =>
    this.places().filter((p) => p.kind === 'building' || p.kind === 'shop'),
  );

  onPickItem(item: VillageBusItem): void {
    this.expanded.set(false);
    this.selectItem.emit(item);
  }

  onRemoveItem(item: VillageBusItem, event: MouseEvent): void {
    event.stopPropagation();
    this.busSvc.removeMessage(item);
  }

  async submitMessage(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.admin.isAdmin()) return;
    const title = this.draftTitle().trim();
    const body = this.draftBody().trim();
    if (!title || !body) return;

    const pid = this.draftPlaceId() || null;
    const linked = pid ? this.places().find((p) => p.id === pid) : null;
    const kind = this.draftKind();

    await this.busSvc.publishMessage({
      kind,
      isPinned: kind === 'ALERT',
      title,
      body,
      icon: linked?.icon ?? (kind === 'ALERT' ? '⚠️' : kind === 'EVENT' ? '🗓️' : '💬'),
      accentColor: linked?.accentColor ?? (kind === 'ALERT' ? '#ef4444' : '#0ea5e9'),
      source: linked ? 'ORGANIZATION' : 'COMMUNITY',
      sourceLabel: linked ? linked.name : (this.draftAuthor().trim() || 'Житель станицы'),
      placeId: linked ? (linked.shop?.id ?? linked.building?.id ?? linked.id) : null,
      dateLabel: 'Только что',
    });

    this.draftTitle.set('');
    this.draftBody.set('');
    this.draftPlaceId.set('');
    this.composeOpen.set(false);
  }
}
