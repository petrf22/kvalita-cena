import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { graphql } from '../models/generated';
import type { LeafletSourceInput } from '../models/generated/graphql';
import { GraphQlService } from './graphql-service';

export const leafletSourceFieldsFragment = graphql(`
  fragment LeafletSourceFields on LeafletSource {
    id
    chain {
      id
      name
      chainType
      country
    }
    name
    fetchKind
    url
    linkPattern
    allowedHosts
    enabled
    checkIntervalHours
    lastCheckedAt
    lastError
    termsNote
  }
`);

/**
 * Zdroje akčních letáků (docs/letaky.md, „Zdroje letáků") — spravuje je jen admin
 * (`Viewer.admin`); server roli vynucuje sám (`LEAFLET_REQUIRES_ADMIN`). Agent zdroje
 * kontroluje podle intervalu a výsledek i chybu zapisuje zpátky.
 */
@Injectable({ providedIn: 'root' })
export class LeafletSourceService {
  private readonly graphQl = inject(GraphQlService);

  list() {
    const document = graphql(`
      query LeafletSources {
        leafletSources {
          ...LeafletSourceFields
        }
      }
    `);
    return this.graphQl.execute(document).pipe(map((data) => data.leafletSources));
  }

  create(input: LeafletSourceInput) {
    const document = graphql(`
      mutation CreateLeafletSource($input: LeafletSourceInput!) {
        createLeafletSource(input: $input) {
          ...LeafletSourceFields
        }
      }
    `);
    return this.graphQl.execute(document, { input }).pipe(map((data) => data.createLeafletSource));
  }

  update(id: string, input: LeafletSourceInput) {
    const document = graphql(`
      mutation UpdateLeafletSource($id: ID!, $input: LeafletSourceInput!) {
        updateLeafletSource(id: $id, input: $input) {
          ...LeafletSourceFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { id, input })
      .pipe(map((data) => data.updateLeafletSource));
  }

  delete(id: string) {
    const document = graphql(`
      mutation DeleteLeafletSource($id: ID!) {
        deleteLeafletSource(id: $id)
      }
    `);
    return this.graphQl.execute(document, { id }).pipe(map((data) => data.deleteLeafletSource));
  }

  /** Vynuluje čas poslední kontroly — agent zdroj vezme při nejbližším běhu. */
  checkNow(id: string) {
    const document = graphql(`
      mutation CheckLeafletSourceNow($id: ID!) {
        checkLeafletSourceNow(id: $id) {
          ...LeafletSourceFields
        }
      }
    `);
    return this.graphQl.execute(document, { id }).pipe(map((data) => data.checkLeafletSourceNow));
  }
}
