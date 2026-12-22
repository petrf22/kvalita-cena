import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { graphql } from '../models/generated';
import type {
  AdminChainFieldsFragment,
  AdminChainsQueryVariables,
  RetailChainInput,
} from '../models/generated/graphql';
import { GraphQlService } from './graphql-service';

export const adminChainFieldsFragment = graphql(`
  fragment AdminChainFields on AdminRetailChain {
    id
    externalId
    name
    country
    category
    format
    owner
    status
    storeCount
    storeCountQualifier
    storeCountAsOf
    aliases
    note
    verified
    sourceUrl
    hidden
    lockedFields
    version
  }
`);

export type AdminChain = AdminChainFieldsFragment;

/** Správa řetězců (docs/retezce.md) — jen admin, server roli vynucuje (`CHAIN_REQUIRES_ADMIN`). */
@Injectable({ providedIn: 'root' })
export class AdminChainService {
  private readonly graphQl = inject(GraphQlService);

  list(variables: AdminChainsQueryVariables) {
    const document = graphql(`
      query AdminChains(
        $query: String
        $country: String
        $status: ChainStatus
        $hidden: Boolean
        $first: Int
        $offset: Int
      ) {
        adminChains(
          query: $query
          country: $country
          status: $status
          hidden: $hidden
          first: $first
          offset: $offset
        ) {
          total
          items {
            ...AdminChainFields
          }
        }
      }
    `);
    return this.graphQl.execute(document, variables).pipe(map((data) => data.adminChains));
  }

  create(country: string, input: RetailChainInput) {
    const document = graphql(`
      mutation CreateChain($country: String!, $input: RetailChainInput!) {
        createChain(country: $country, input: $input) {
          ...AdminChainFields
        }
      }
    `);
    return this.graphQl.execute(document, { country, input }).pipe(map((data) => data.createChain));
  }

  update(id: string, version: number, input: RetailChainInput) {
    const document = graphql(`
      mutation UpdateChain($id: ID!, $version: Int!, $input: RetailChainInput!) {
        updateChain(id: $id, version: $version, input: $input) {
          ...AdminChainFields
        }
      }
    `);
    return this.graphQl
      .execute(document, { id, version, input })
      .pipe(map((data) => data.updateChain));
  }

  setHidden(id: string, hidden: boolean) {
    const document = graphql(`
      mutation SetChainHidden($id: ID!, $hidden: Boolean!) {
        setChainHidden(id: $id, hidden: $hidden) {
          ...AdminChainFields
        }
      }
    `);
    return this.graphQl.execute(document, { id, hidden }).pipe(map((data) => data.setChainHidden));
  }
}
