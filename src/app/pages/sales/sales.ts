
import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, Product, Sale } from '../../core/services/api.service';
import { finalize } from 'rxjs';

@Component({
  selector: 'app-sales',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './sales.html',
  styleUrl: './sales.scss',
})
export class Sales implements OnInit {
  private readonly api = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);
  deletingSaleId: string | null = null;

  sales: Sale[] = [];
  products: Product[] = [];
  customers: string[] = [];

  loading = true;
  submitting = false;
  error = '';
  success = '';

  showForm = false;

  newSale = {
    customer: '',
    productId: '',
    qty: 1,
    status: 'Selesai',
    method: 'Tunai',
  };

  ngOnInit(): void {
    this.loadSales();
  }

  loadSales(): void {
    this.loading = true;
    this.error = '';
    this.cdr.detectChanges();

    this.api.refreshBootstrap().subscribe({
      next: (data) => {
        console.log('[SALES] Response:', data);

        this.sales = data.sales ?? [];
        this.products = data.products ?? [];
        this.customers = data.customers ?? [];

        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('[SALES] Error:', err);

        this.error =
          err?.error?.error || 'Gagal mengambil data penjualan.';

        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  deleteSale(sale: Sale): void {
    const confirmed = confirm(
      `Hapus transaksi ${sale.id}?\n\n` +
      `Stok produk akan dikembalikan sebanyak ${sale.items} unit.`
    );

    if (!confirmed) return;

    this.deletingSaleId = sale.id;
    this.error = '';
    this.success = '';

    this.api.deleteSale(sale.id).subscribe({
      next: (result) => {
        this.deletingSaleId = null;
        this.success = result.message;
        this.loadSales();
      },
      error: (err) => {
        this.deletingSaleId = null;
        this.error =
          err?.error?.error || 'Gagal menghapus transaksi.';
      },
    });
  }

  get selectedProduct(): Product | undefined {
    return this.products.find(
      product => product.id === this.newSale.productId
    );
  }

  get estimatedTotal(): number {
    return (this.selectedProduct?.price ?? 0) * this.newSale.qty;
  }

  get totalTransactions(): number {
    return this.sales.length;
  }

  get totalRevenue(): number {
    return this.sales
      .filter(sale => sale.status === 'Selesai')
      .reduce((total, sale) => total + Number(sale.total), 0);
  }

  get totalItemsSold(): number {
    return this.sales.reduce(
      (total, sale) => total + Number(sale.items),
      0
    );
  }

  openCreateForm(): void {
    this.newSale = {
      customer: '',
      productId: '',
      qty: 1,
      status: 'Selesai',
      method: 'Tunai',
    };

    this.error = '';
    this.success = '';
    this.showForm = true;
  }

  closeForm(): void {
    if (this.submitting) return;
    this.showForm = false;
  }

  createSale(): void {
    const product = this.selectedProduct;
    const qty = Number(this.newSale.qty);
    const customer = this.newSale.customer.trim();

    if (!customer || !product) {
      this.error = 'Pilih produk dan isi nama pelanggan.';
      return;
    }

    if (!Number.isInteger(qty) || qty < 1) {
      this.error = 'Jumlah pembelian minimal 1.';
      return;
    }

    if (qty > product.stock) {
      this.error = `Stok tidak mencukupi. Stok tersedia: ${product.stock}.`;
      return;
    }

    this.submitting = true;
    this.error = '';

    this.api.createSale({
      customer,
      productId: product.id,
      qty,
      status: this.newSale.status,
      method: this.newSale.method,
    }).subscribe({
      next: (result) => {
        // Tutup modal setelah transaksi berhasil.
        this.showForm = false;
        this.submitting = false;
        this.error = '';
        this.success = `Transaksi ${result.id} berhasil dibuat.`;

        // Reset form.
        this.newSale = {
          customer: '',
          productId: '',
          qty: 1,
          status: 'Selesai',
          method: 'Tunai',
        };

        // Refresh data setelah modal ditutup.
        this.loadSales();
      },
      error: (err) => {
        this.submitting = false;
        this.error =
          err?.error?.error || 'Gagal menyimpan transaksi.';
      },
    });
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
}
