import { HttpClient } from "@angular/common/http";
import { Injectable } from "@angular/core";
import { Observable } from "rxjs";

@Injectable({
  providedIn: 'root'
})
export abstract class ModelService<Model> {
  abstract endpointUrl: string;
  abstract api: string;
  abstract itemUrl(item: Model): string;

  constructor(protected http: HttpClient) {
  }

  fetchData(id: string): Observable<Model> {
    const url = `${this.endpointUrl}/${id}`
    var payload = this.http.get<Model>(url);
    return payload;
  }

  create(body: unknown): Observable<Model> {
    return this.http.post<Model>(this.endpointUrl, body);
  }

  update(id: string, body: unknown): Observable<Model> {
    return this.http.patch<Model>(`${this.endpointUrl}/${id}`, body);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.endpointUrl}/${id}`);
  }
}
