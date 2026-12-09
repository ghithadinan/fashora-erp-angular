import { CommonModule } from '@angular/common';
import {
  Component,
  OnInit,
  ChangeDetectorRef,
  inject,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ApiService,
  Product,
  Sale,
} from '../../core/services/api.service';

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './reports.html',
  styleUrl: './reports.scss',
})
export class Reports implements OnInit {
  private readonly api = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);
  updatingSaleId: string | null = null;

  products: Product[] = [];
  sales: Sale[] = [];

  loading = true;
  error = '';
  search = '';

  ngOnInit(): void {
    this.loadReports();
  }

  loadReports(): void {
    this.loading = true;
    this.error = '';
    this.cdr.detectChanges();

    this.api.refreshBootstrap().subscribe({
      next: (data) => {
        this.products = data.products ?? [];
        this.sales = data.sales ?? [];

        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('[REPORTS] Error:', err);

        this.error =
          err?.error?.error || 'Gagal mengambil data laporan.';

        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  get totalRevenue(): number {
    return this.sales
      .filter(sale => sale.status === 'Selesai')
      .reduce((total, sale) => total + Number(sale.total), 0);
  }

  get totalTransactions(): number {
    return this.sales.length;
  }

  get completedTransactions(): number {
    return this.sales.filter(
      sale => sale.status === 'Selesai'
    ).length;
  }

  get averageOrder(): number {
    return this.completedTransactions > 0
      ? this.totalRevenue / this.completedTransactions
      : 0;
  }

  get stockValue(): number {
    return this.products.reduce(
      (total, product) =>
        total + Number(product.price) * Number(product.stock),
      0
    );
  }

  get statusSummary() {
    const statuses = [
      'Selesai',
      'Diproses',
      'Menunggu Bayar',
    ];

    return statuses.map(status => ({
      name: status,
      count: this.sales.filter(
        sale => sale.status === status
      ).length,
    }));
  }

  get categorySummary() {
    const categories = new Map<string, number>();

    this.products.forEach(product => {
      const category = product.category || 'Lainnya';
      categories.set(
        category,
        (categories.get(category) ?? 0) + 1
      );
    });

    return Array.from(categories.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }

  get filteredSales(): Sale[] {
    const keyword = this.search.trim().toLowerCase();

    if (!keyword) return this.sales;

    return this.sales.filter(sale =>
      sale.id.toLowerCase().includes(keyword) ||
      sale.customer.toLowerCase().includes(keyword)
    );
  }

  formatRupiah(value: number): string {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(value);
  }

  getStatusClass(status: string): string {
    switch (status) {
      case 'Selesai':
        return 'status-completed';
      case 'Diproses':
        return 'status-processing';
      case 'Menunggu Bayar':
        return 'status-pending';
      default:
        return '';
    }
  }

  updateSaleStatus(sale: Sale, status: string): void {
    if (sale.status === status) return;

    const oldStatus = sale.status;

    this.updatingSaleId = sale.id;
    this.error = '';

    this.api.updateSaleStatus(sale.id, status).subscribe({
      next: () => {
        sale.status = status;
        this.updatingSaleId = null;
        this.cdr.detectChanges();

        // Refresh statistik laporan
        this.loadReports();
      },
      error: (err) => {
        this.updatingSaleId = null;
        this.error =
          err?.error?.error || 'Gagal memperbarui status transaksi.';

        sale.status = oldStatus;
        this.cdr.detectChanges();
      },
    });
  }
}
