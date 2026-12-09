import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, shareReplay, tap, throwError } from 'rxjs';

export interface Product {
  id: string;
  name: string;
  category: string;
  variant: string;
  price: number;
  stock: number;
  sold: number;
  emoji: string;
}

export interface Sale {
  id: string;
  customer: string;
  date: string;
  items: number;
  total: number;
  status: string;
  method: string;
}

export interface BootstrapData {
  products: Product[];
  sales: Sale[];
  customers: string[];
}

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl =
    'https://fashora-erp.fashora-erp.workers.dev/api';

  private bootstrapCache?: Observable<BootstrapData>;

  getBootstrap(): Observable<BootstrapData> {
    if (!this.bootstrapCache) {
      this.bootstrapCache = this.http
        .get<BootstrapData>(`${this.apiUrl}/bootstrap`)
        .pipe(
          shareReplay(1),
          catchError(error => {
            this.bootstrapCache = undefined;
            return throwError(() => error);
          })
        );
    }

    return this.bootstrapCache;
  }

  refreshBootstrap(): Observable<BootstrapData> {
    this.bootstrapCache = undefined;
    return this.getBootstrap();
  }

  createProduct(product: Product): Observable<{ ok: boolean }> {
    return this.http
      .post<{ ok: boolean }>(`${this.apiUrl}/products`, product)
      .pipe(tap(() => this.refreshBootstrap()));
  }

  deleteProduct(id: string): Observable<{ ok: boolean }> {
    return this.http
      .delete<{ ok: boolean }>(
        `${this.apiUrl}/products/${encodeURIComponent(id)}`
      )
      .pipe(tap(() => this.refreshBootstrap()));
  }

  createSale(data: {
    customer: string;
    productId: string;
    qty: number;
    status: string;
    method?: string;
  }): Observable<{ ok: boolean; id: string; total: number }> {
    return this.http
      .post<{ ok: boolean; id: string; total: number }>(
        `${this.apiUrl}/sales`,
        data
      )
      .pipe(tap(() => this.refreshBootstrap()));
  }

  restock(data: {
    productId: string;
    qty: number;
  }): Observable<{ ok: boolean }> {
    return this.http
      .post<{ ok: boolean }>(`${this.apiUrl}/restock`, data)
      .pipe(tap(() => this.refreshBootstrap()));
  }

  deleteSale(id: string): Observable<{
    ok: boolean;
    message: string;
    restoredStock: number;
  }> {
    return this.http.delete<{
      ok: boolean;
      message: string;
      restoredStock: number;
    }>(
      `${this.apiUrl}/sales/${encodeURIComponent(id)}`
    ).pipe(
      tap(() => {
        this.bootstrapCache = undefined;
      })
    );
  }
}
