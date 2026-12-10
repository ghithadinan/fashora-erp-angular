import { CommonModule } from '@angular/common';
import { Component, ChangeDetectorRef, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { marked } from 'marked';
import { APP_CONFIG } from '../../../app.config';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  time: Date;
}

@Component({
  selector: 'app-ai-agent',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ai-agent.html',
  styleUrl: './ai-agent.scss',
})
export class AiAgent {
  private readonly api = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);

  message = '';
  loading = false;

  messages: ChatMessage[] = [
    {
      role: 'assistant',
      content: `Halo! Saya ${APP_CONFIG.brandName} AI Assistant. Saya bisa membantu menganalisis penjualan, stok produk, pelanggan, dan performa bisnis tokomu.`,
      time: new Date(),
    },
  ];

  suggestions = [
    {
      icon: '✧',
      text: `Bagaimana performa penjualan ${APP_CONFIG.brandName} saat ini?`,
    },
    {
      icon: '✧',
      text: 'Apa saja 5 produk paling laris dan bagaimana kondisi stoknya?',
    },
    {
      icon: '✧',
      text: 'Produk apa saja yang stoknya menipis dan perlu segera restock?',
    },
    {
      icon: '✧',
      text: 'Siapa pelanggan dengan kontribusi pembelian terbesar?',
    },
    {
      icon: '✧',
      text: `Apa 3 rekomendasi strategi untuk meningkatkan penjualan ${APP_CONFIG.brandName}?`,
    },
  ];

  sendMessage(text?: string): void {
    const content = (text ?? this.message).trim();

    if (!content || this.loading) return;

    this.messages.push({
      role: 'user',
      content,
      time: new Date(),
    });

    this.message = '';
    this.loading = true;
    this.cdr.detectChanges();

    const history = this.messages
      .slice(-11, -1)
      .map(({ role, content }) => ({ role, content }));

    this.api.chatWithAi(content, history).subscribe({
      next: (response) => {
        this.messages.push({
          role: 'assistant',
          content: response.reply,
          time: new Date(),
        });

        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (error) => {
        this.messages.push({
          role: 'assistant',
          content:
            error?.error?.error ||
            'Maaf, AI Agent belum dapat memproses permintaan. Silakan coba lagi.',
          time: new Date(),
        });

        this.loading = false;
        this.cdr.detectChanges();
      },
    });
  }

  onEnter(event: Event): void {
    const keyboardEvent = event as KeyboardEvent;

    if (!keyboardEvent.shiftKey) {
      keyboardEvent.preventDefault();
      this.sendMessage();
    }
  }

  renderMarkdown(content: string): string {
    return marked.parse(content, {
      async: false,
    }) as string;
  }

  clearChat(): void {
    this.messages = [
      {
        role: 'assistant',
        content: 'Percakapan baru dimulai. Ada yang bisa saya bantu?',
        time: new Date(),
      },
    ];
  }

  protected readonly APP_CONFIG = APP_CONFIG;
}
