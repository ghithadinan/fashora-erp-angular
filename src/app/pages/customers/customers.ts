import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, Sale } from '../../core/services/api.service';

@Component({
  selector: 'app-customers',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './customers.html',
  styleUrl: './customers.scss',
})
export class Customers implements OnInit {
  private readonly api = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);

  customers: string[] = [];
  sales: Sale[] = [];

  loading = true;
  submitting = false;
  error = '';
  success = '';

  search = '';
  showForm = false;
  newCustomer = '';

  ngOnInit(): void {
    this.loadCustomers();
  }

  loadCustomers(): void {
    this.loading = true;
    this.error = '';
    this.cdr.detectChanges();

    this.api.refreshBootstrap().subscribe({
      next: (data) => {
        console.log('[CUSTOMERS] Response:', data);

        this.customers = data.customers ?? [];
        this.sales = data.sales ?? [];

        this.loading = false;
        this.cdr.detectChanges();

        console.log('[CUSTOMERS] Loaded:', this.customers);
      },
      error: (err) => {
        console.error('[CUSTOMERS] Error:', err);

        this.error =
          err?.error?.error || 'Gagal mengambil data pelanggan.';

        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  get filteredCustomers(): string[] {
    const keyword = this.search.trim().toLowerCase();

    if (!keyword) return this.customers;

    return this.customers.filter(customer =>
      customer.toLowerCase().includes(keyword)
    );
  }

  get totalTransactions(): number {
    return this.sales.length;
  }

  get totalCustomers(): number {
    return this.customers.length;
  }

  getCustomerTransactions(customer: string): number {
    return this.sales.filter(
      sale => sale.customer.toLowerCase() === customer.toLowerCase()
    ).length;
  }

  getCustomerRevenue(customer: string): number {
    return this.sales
      .filter(
        sale =>
          sale.customer.toLowerCase() === customer.toLowerCase() &&
          sale.status === 'Selesai'
      )
      .reduce((total, sale) => total + Number(sale.total), 0);
  }

  openCreateForm(): void {
    this.newCustomer = '';
    this.error = '';
    this.showForm = true;
  }

  closeForm(): void {
    if (this.submitting) return;
    this.showForm = false;
  }

  createCustomer(): void {
    const name = this.newCustomer.trim();

    if (!name) {
      this.error = 'Nama pelanggan wajib diisi.';
      return;
    }

    const exists = this.customers.some(
      customer => customer.toLowerCase() === name.toLowerCase()
    );

    if (exists) {
      this.error = 'Pelanggan dengan nama tersebut sudah terdaftar.';
      return;
    }

    this.submitting = true;
    this.error = '';

    this.api.createCustomer(name).subscribe({
      next: () => {
        this.submitting = false;
        this.showForm = false;
        this.success = 'Pelanggan berhasil ditambahkan.';
        this.loadCustomers();
      },
      error: (err) => {
        this.submitting = false;
        this.error = err?.error?.error || 'Gagal menambahkan pelanggan.';
      },
    });
  }

  deleteCustomer(customer: string): void {
    const transactionCount = this.getCustomerTransactions(customer);

    if (transactionCount > 0) {
      this.error =
        `Pelanggan ${customer} memiliki ${transactionCount} transaksi. ` +
        'Tidak dapat dihapus agar riwayat penjualan tetap aman.';
      return;
    }

    if (!confirm(`Hapus pelanggan "${customer}"?`)) return;

    this.error = '';
    this.success = '';

    this.api.deleteCustomer(customer).subscribe({
      next: () => {
        this.success = `Pelanggan ${customer} berhasil dihapus.`;
        this.loadCustomers();
      },
      error: (err) => {
        this.error = err?.error?.error || 'Gagal menghapus pelanggan.';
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
}
