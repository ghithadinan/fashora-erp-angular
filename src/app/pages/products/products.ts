import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, Product } from '../../core/services/api.service';
import { APP_CONFIG } from '../../../app.config';

@Component({
  selector: 'app-products',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './products.html',
  styleUrl: './products.scss',
})
export class Products implements OnInit {
  private readonly api = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);

  products: Product[] = [];
  loading = true;
  error = '';

  search = '';
  selectedCategory = 'Semua';

  showForm = false;
  showRestockForm = false;

  categories: string[] = [];

  newProduct = {
    id: '',
    name: '',
    category: '',
    variant: '',
    price: 0,
    stock: 0,
    sold: 0,
    emoji: '👕'
  };

  restockProduct?: Product;
  restockQty = 1;

  ngOnInit(): void {
    this.loadProducts();
  }

  deleteProduct(product: Product): void {
    const confirmed = confirm(
      `Yakin ingin menghapus produk "${product.name}"?`
    );

    if (!confirmed) return;

    this.api.deleteProduct(product.id).subscribe({
      next: () => {
        this.loadProducts();
      },
      error: (err) => {
        this.error =
          err?.error?.error || 'Gagal menghapus produk.';
        this.cdr.markForCheck();
      }
    });
  }

  loadProducts(): void {
    this.loading = true;
    this.error = '';

    this.api.refreshBootstrap().subscribe({
      next: (data) => {
        this.products = data.products ?? [];
        this.categories = [
          'Semua',
          ...new Set(this.products.map(p => p.category).filter(Boolean))
        ];

        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.error = err?.error?.error || 'Gagal mengambil data produk.';
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  get filteredProducts(): Product[] {
    const keyword = this.search.toLowerCase().trim();

    return this.products.filter(product => {
      const matchSearch =
        product.name.toLowerCase().includes(keyword) ||
        product.category.toLowerCase().includes(keyword) ||
        product.variant.toLowerCase().includes(keyword);

      const matchCategory =
        this.selectedCategory === 'Semua' ||
        product.category === this.selectedCategory;

      return matchSearch && matchCategory;
    });
  }

  openCreateForm(): void {
    this.newProduct = {
      id: '',
      name: '',
      category: '',
      variant: '',
      price: 0,
      stock: 0,
      sold: 0,
      emoji: '👕'
    };

    this.showForm = true;
  }

  createProduct(): void {
    if (
      !this.newProduct.name.trim() ||
      !this.newProduct.category.trim() ||
      !this.newProduct.variant.trim() ||
      this.newProduct.price <= 0 ||
      this.newProduct.stock < 0
    ) {
      this.error = 'Lengkapi data produk dengan benar.';
      return;
    }

    this.api.createProduct(this.newProduct).subscribe({
      next: () => {
        this.showForm = false;
        this.loadProducts();
      },
      error: (err) => {
        this.error = err?.error?.error || 'Gagal menambahkan produk.';
        this.cdr.markForCheck();
      }
    });
  }

  openRestock(product: Product): void {
    this.restockProduct = product;
    this.restockQty = 1;
    this.showRestockForm = true;
  }

  restock(): void {
    if (!this.restockProduct || this.restockQty < 1) return;

    this.api.restock({
      productId: this.restockProduct.id,
      qty: this.restockQty
    }).subscribe({
      next: () => {
        this.showRestockForm = false;
        this.loadProducts();
      },
      error: (err) => {
        this.error = err?.error?.error || 'Gagal melakukan restock.';
        this.cdr.markForCheck();
      }
    });
  }

  formatRupiah(value: number): string {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0
    }).format(value);
  }

  protected readonly APP_CONFIG = APP_CONFIG;
}
