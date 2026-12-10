
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { ApiService, Product, Sale } from '../../core/services/api.service';
import { APP_CONFIG } from '../../../app.config';

interface ChartItem {
  label: string;
  revenue: number;
  height: number;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard implements OnInit {
  private readonly api = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);

  products: Product[] = [];
  sales: Sale[] = [];
  customers: string[] = [];

  completedSales: Sale[] = [];
  topProducts: Product[] = [];
  latestSales: Sale[] = [];
  chart: ChartItem[] = [];

  totalRevenue = 0;
  totalTransactions = 0;
  lowStockProducts = 0;
  averageTransaction = 0;
  totalUnitsSold = 0;

  loading = true;
  error = '';

  ngOnInit(): void {
    this.loadDashboard();
  }

  loadDashboard(): void {
    this.loading = true;
    this.error = '';

    this.api.refreshBootstrap().subscribe({
      next: (data) => {
        this.products = data.products ?? [];
        this.sales = data.sales ?? [];
        this.customers = data.customers ?? [];

        this.calculateDashboard();
        this.buildChart();

        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.error =
          err?.error?.error || 'Gagal mengambil data dashboard.';

        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  private calculateDashboard(): void {
    this.completedSales = this.sales.filter(s =>
      this.isCompleted(s.status)
    );

    this.totalRevenue = this.completedSales.reduce(
      (total, sale) => total + Number(sale.total || 0),
      0
    );

    this.totalTransactions = this.sales.length;

    this.lowStockProducts = this.products.filter(
      product => Number(product.stock) <= 8
    ).length;

    this.averageTransaction = this.completedSales.length
      ? this.totalRevenue / this.completedSales.length
      : 0;

    this.totalUnitsSold = this.products.reduce(
      (total, product) => total + Number(product.sold || 0),
      0
    );

    this.topProducts = [...this.products]
      .sort((a, b) => Number(b.sold) - Number(a.sold))
      .slice(0, 5);

    this.latestSales = [...this.sales]
      .sort((a, b) => this.toDate(b.date).getTime() - this.toDate(a.date).getTime())
      .slice(0, 5);
  }

  private buildChart(): void {
    const dates = this.sales
      .filter(sale => sale.date)
      .map(sale => this.toDate(sale.date))
      .filter(date => date.getTime() > 0)
      .sort((a, b) => a.getTime() - b.getTime());

    const endDate = dates.length
      ? dates[dates.length - 1]
      : new Date();

    const revenueByDate = new Map<string, number>();

    for (const sale of this.completedSales) {
      const key = this.dateKey(this.toDate(sale.date));

      if (!key) continue;

      revenueByDate.set(
        key,
        (revenueByDate.get(key) ?? 0) + Number(sale.total || 0)
      );
    }

    const items: ChartItem[] = [];

    for (let i = 6; i >= 0; i--) {
      const date = new Date(endDate);
      date.setDate(date.getDate() - i);

      const key = this.dateKey(date);

      items.push({
        label: date.toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short'
        }),
        revenue: revenueByDate.get(key) ?? 0,
        height: 0
      });
    }

    const maxRevenue = Math.max(
      ...items.map(item => item.revenue),
      1
    );

    this.chart = items.map(item => ({
      ...item,
      height: item.revenue
        ? Math.max((item.revenue / maxRevenue) * 100, 5)
        : 0
    }));
  }

  isCompleted(status: string): boolean {
    return ['selesai', 'completed', 'success'].includes(
      String(status).toLowerCase()
    );
  }

  statusClass(status: string): string {
    const value = String(status).toLowerCase();

    if (this.isCompleted(value)) return 'success';

    if (
      value.includes('batal') ||
      value.includes('cancel')
    ) {
      return 'danger';
    }

    return 'warning';
  }

  formatRupiah(value: number): string {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0
    }).format(value);
  }

  formatDate(value: string): string {
    const date = this.toDate(value);

    if (date.getTime() <= 0) return '-';

    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).format(date);
  }

  private toDate(value: string): Date {
    if (!value) return new Date(0);

    const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);

    if (match) {
      return new Date(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3])
      );
    }

    const parsed = new Date(value);

    return Number.isNaN(parsed.getTime())
      ? new Date(0)
      : parsed;
  }

  private dateKey(date: Date): string {
    if (date.getTime() <= 0) return '';

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  protected readonly APP_CONFIG = APP_CONFIG;
}
