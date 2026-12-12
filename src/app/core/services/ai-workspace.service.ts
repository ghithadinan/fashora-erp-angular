import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';

@Injectable({ providedIn: 'root' })
export class AiWorkspaceService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl =
    'https://fashora-erp.fashora-erp.workers.dev/api/ai';

  runTask(agent: string, task: string) {
    return this.http.post(`${this.apiUrl}/tasks`, {
      agent,
      task
    });
  }

  getAgents() {
    return this.http.get(`${this.apiUrl}/agents`);
  }

  getActivity() {
    return this.http.get(`${this.apiUrl}/activity`);
  }
}
