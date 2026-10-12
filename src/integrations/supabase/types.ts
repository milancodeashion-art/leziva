export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      addresses: {
        Row: {
          city: string
          created_at: string
          full_name: string
          id: string
          is_default: boolean
          line1: string
          line2: string | null
          phone: string
          pincode: string
          state: string
          updated_at: string
          user_id: string
        }
        Insert: {
          city: string
          created_at?: string
          full_name: string
          id?: string
          is_default?: boolean
          line1: string
          line2?: string | null
          phone: string
          pincode: string
          state: string
          updated_at?: string
          user_id: string
        }
        Update: {
          city?: string
          created_at?: string
          full_name?: string
          id?: string
          is_default?: boolean
          line1?: string
          line2?: string | null
          phone?: string
          pincode?: string
          state?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "addresses_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: number
          metadata: Json
          request_id: string | null
          resource_id: string | null
          resource_type: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: never
          metadata?: Json
          request_id?: string | null
          resource_id?: string | null
          resource_type: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: never
          metadata?: Json
          request_id?: string | null
          resource_id?: string | null
          resource_type?: string
        }
        Relationships: []
      }
      cart_items: {
        Row: {
          cart_id: string
          created_at: string
          id: string
          quantity: number
          unit_price_seen_paise: number
          updated_at: string
          variant_id: string
        }
        Insert: {
          cart_id: string
          created_at?: string
          id?: string
          quantity: number
          unit_price_seen_paise: number
          updated_at?: string
          variant_id: string
        }
        Update: {
          cart_id?: string
          created_at?: string
          id?: string
          quantity?: number
          unit_price_seen_paise?: number
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_cart_id_fkey"
            columns: ["cart_id"]
            isOneToOne: false
            referencedRelation: "carts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cart_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      carts: {
        Row: {
          created_at: string
          expires_at: string | null
          guest_token_hash: string | null
          id: string
          status: Database["public"]["Enums"]["cart_status"]
          updated_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          expires_at?: string | null
          guest_token_hash?: string | null
          id?: string
          status?: Database["public"]["Enums"]["cart_status"]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          guest_token_hash?: string | null
          id?: string
          status?: Database["public"]["Enums"]["cart_status"]
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "carts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_published: boolean
          name: string
          parent_id: string | null
          slug: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_published?: boolean
          name: string
          parent_id?: string | null
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_published?: boolean
          name?: string
          parent_id?: string | null
          slug?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      checkout_settings: {
        Row: {
          cod_enabled: boolean
          cod_max_order_paise: number | null
          cod_shipping_paise: number
          gst_high_rate: number
          gst_low_rate: number
          gst_threshold_paise: number
          id: number
          prepaid_shipping_paise: number
          prices_include_tax: boolean
          razorpay_enabled: boolean
          reservation_minutes: number
          updated_at: string
        }
        Insert: {
          cod_enabled?: boolean
          cod_max_order_paise?: number | null
          cod_shipping_paise?: number
          gst_high_rate?: number
          gst_low_rate?: number
          gst_threshold_paise?: number
          id?: number
          prepaid_shipping_paise?: number
          prices_include_tax?: boolean
          razorpay_enabled?: boolean
          reservation_minutes?: number
          updated_at?: string
        }
        Update: {
          cod_enabled?: boolean
          cod_max_order_paise?: number | null
          cod_shipping_paise?: number
          gst_high_rate?: number
          gst_low_rate?: number
          gst_threshold_paise?: number
          id?: number
          prepaid_shipping_paise?: number
          prices_include_tax?: boolean
          razorpay_enabled?: boolean
          reservation_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      collections: {
        Row: {
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_published: boolean
          name: string
          slug: string
          sort_order: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_published?: boolean
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_published?: boolean
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      coupon_redemptions: {
        Row: {
          coupon_id: string
          created_at: string
          order_id: string
          user_id: string
        }
        Insert: {
          coupon_id: string
          created_at?: string
          order_id: string
          user_id: string
        }
        Update: {
          coupon_id?: string
          created_at?: string
          order_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coupon_redemptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coupon_redemptions_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          code: string
          created_at: string
          description: string | null
          ends_at: string | null
          id: string
          is_active: boolean
          max_discount_paise: number | null
          min_order_paise: number
          per_user_limit: number
          starts_at: string | null
          type: Database["public"]["Enums"]["coupon_type"]
          usage_limit: number | null
          used_count: number
          value: number
        }
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          ends_at?: string | null
          id?: string
          is_active?: boolean
          max_discount_paise?: number | null
          min_order_paise?: number
          per_user_limit?: number
          starts_at?: string | null
          type: Database["public"]["Enums"]["coupon_type"]
          usage_limit?: number | null
          used_count?: number
          value: number
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          ends_at?: string | null
          id?: string
          is_active?: boolean
          max_discount_paise?: number | null
          min_order_paise?: number
          per_user_limit?: number
          starts_at?: string | null
          type?: Database["public"]["Enums"]["coupon_type"]
          usage_limit?: number | null
          used_count?: number
          value?: number
        }
        Relationships: []
      }
      data_deletion_requests: {
        Row: {
          created_at: string
          id: string
          processed_at: string | null
          processed_by: string | null
          reason: string | null
          status: Database["public"]["Enums"]["deletion_status"]
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          processed_at?: string | null
          processed_by?: string | null
          reason?: string | null
          status?: Database["public"]["Enums"]["deletion_status"]
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          processed_at?: string | null
          processed_by?: string | null
          reason?: string | null
          status?: Database["public"]["Enums"]["deletion_status"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "data_deletion_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_movements: {
        Row: {
          actor_id: string | null
          created_at: string
          delta: number
          id: number
          note: string | null
          reason: Database["public"]["Enums"]["inventory_reason"]
          stock_after: number
          variant_id: string
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          delta: number
          id?: never
          note?: string | null
          reason: Database["public"]["Enums"]["inventory_reason"]
          stock_after: number
          variant_id: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          delta?: number
          id?: never
          note?: string | null
          reason?: Database["public"]["Enums"]["inventory_reason"]
          stock_after?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_subscriptions: {
        Row: {
          consent_text: string
          consented_at: string
          email: string
          id: string
          normalized_email: string
          unsubscribed_at: string | null
        }
        Insert: {
          consent_text: string
          consented_at?: string
          email: string
          id?: string
          normalized_email: string
          unsubscribed_at?: string | null
        }
        Update: {
          consent_text?: string
          consented_at?: string
          email?: string
          id?: string
          normalized_email?: string
          unsubscribed_at?: string | null
        }
        Relationships: []
      }
      order_items: {
        Row: {
          color: string
          discount_paise: number
          id: string
          image_url: string | null
          line_total_paise: number
          order_id: string
          product_id: string
          product_name: string
          product_slug: string
          quantity: number
          size: string
          sku: string
          tax_paise: number
          tax_rate: number
          unit_price_paise: number
          variant_id: string
        }
        Insert: {
          color: string
          discount_paise?: number
          id?: string
          image_url?: string | null
          line_total_paise: number
          order_id: string
          product_id: string
          product_name: string
          product_slug: string
          quantity: number
          size: string
          sku: string
          tax_paise: number
          tax_rate: number
          unit_price_paise: number
          variant_id: string
        }
        Update: {
          color?: string
          discount_paise?: number
          id?: string
          image_url?: string | null
          line_total_paise?: number
          order_id?: string
          product_id?: string
          product_name?: string
          product_slug?: string
          quantity?: number
          size?: string
          sku?: string
          tax_paise?: number
          tax_rate?: number
          unit_price_paise?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          actor_id: string | null
          created_at: string
          id: number
          note: string | null
          order_id: string
          payment_status: Database["public"]["Enums"]["payment_status"]
          status: Database["public"]["Enums"]["order_status"]
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: never
          note?: string | null
          order_id: string
          payment_status: Database["public"]["Enums"]["payment_status"]
          status: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: never
          note?: string | null
          order_id?: string
          payment_status?: Database["public"]["Enums"]["payment_status"]
          status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          billing_address: Json
          coupon_code: string | null
          coupon_id: string | null
          created_at: string
          currency: string
          discount_paise: number
          email: string
          expires_at: string | null
          id: string
          idempotency_key: string
          order_number: string
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_status: Database["public"]["Enums"]["payment_status"]
          placed_at: string
          prices_include_tax: boolean
          razorpay_order_id: string | null
          shipping_address: Json
          shipping_paise: number
          status: Database["public"]["Enums"]["order_status"]
          subtotal_paise: number
          tax_paise: number
          total_paise: number
          updated_at: string
          user_id: string
        }
        Insert: {
          billing_address: Json
          coupon_code?: string | null
          coupon_id?: string | null
          created_at?: string
          currency?: string
          discount_paise?: number
          email: string
          expires_at?: string | null
          id?: string
          idempotency_key: string
          order_number: string
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_status: Database["public"]["Enums"]["payment_status"]
          placed_at?: string
          prices_include_tax: boolean
          razorpay_order_id?: string | null
          shipping_address: Json
          shipping_paise?: number
          status: Database["public"]["Enums"]["order_status"]
          subtotal_paise: number
          tax_paise?: number
          total_paise: number
          updated_at?: string
          user_id: string
        }
        Update: {
          billing_address?: Json
          coupon_code?: string | null
          coupon_id?: string | null
          created_at?: string
          currency?: string
          discount_paise?: number
          email?: string
          expires_at?: string | null
          id?: string
          idempotency_key?: string
          order_number?: string
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_status?: Database["public"]["Enums"]["payment_status"]
          placed_at?: string
          prices_include_tax?: boolean
          razorpay_order_id?: string | null
          shipping_address?: Json
          shipping_paise?: number
          status?: Database["public"]["Enums"]["order_status"]
          subtotal_paise?: number
          tax_paise?: number
          total_paise?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_events: {
        Row: {
          event_type: string
          provider: string
          provider_event_id: string
          provider_order_id: string | null
          provider_payment_id: string | null
          received_at: string
          result: string | null
        }
        Insert: {
          event_type: string
          provider?: string
          provider_event_id: string
          provider_order_id?: string | null
          provider_payment_id?: string | null
          received_at?: string
          result?: string | null
        }
        Update: {
          event_type?: string
          provider?: string
          provider_event_id?: string
          provider_order_id?: string | null
          provider_payment_id?: string | null
          received_at?: string
          result?: string | null
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount_paise: number
          created_at: string
          failure_code: string | null
          failure_reason: string | null
          id: string
          method: string | null
          order_id: string
          provider: string
          provider_order_id: string | null
          provider_payment_id: string | null
          signature_verified: boolean
          status: string
        }
        Insert: {
          amount_paise: number
          created_at?: string
          failure_code?: string | null
          failure_reason?: string | null
          id?: string
          method?: string | null
          order_id: string
          provider?: string
          provider_order_id?: string | null
          provider_payment_id?: string | null
          signature_verified?: boolean
          status: string
        }
        Update: {
          amount_paise?: number
          created_at?: string
          failure_code?: string | null
          failure_reason?: string | null
          id?: string
          method?: string | null
          order_id?: string
          provider?: string
          provider_order_id?: string | null
          provider_payment_id?: string | null
          signature_verified?: boolean
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      product_collections: {
        Row: {
          collection_id: string
          product_id: string
        }
        Insert: {
          collection_id: string
          product_id: string
        }
        Update: {
          collection_id?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_collections_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_collections_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          alt: string
          id: string
          is_primary: boolean
          media_type: string
          product_id: string
          sort_order: number
          storage_key: string | null
          url: string
          variant_id: string | null
        }
        Insert: {
          alt: string
          id?: string
          is_primary?: boolean
          media_type?: string
          product_id: string
          sort_order?: number
          storage_key?: string | null
          url: string
          variant_id?: string | null
        }
        Update: {
          alt?: string
          id?: string
          is_primary?: boolean
          media_type?: string
          product_id?: string
          sort_order?: number
          storage_key?: string | null
          url?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_images_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          color: string
          color_hex: string | null
          compare_at_paise: number | null
          created_at: string
          height_mm: number | null
          id: string
          image_id: string | null
          is_active: boolean
          length_mm: number | null
          low_stock_threshold: number
          price_paise: number | null
          product_id: string
          size: string
          sku: string
          stock_available: number | null
          stock_on_hand: number
          stock_reserved: number
          updated_at: string
          weight_grams: number | null
          width_mm: number | null
        }
        Insert: {
          color: string
          color_hex?: string | null
          compare_at_paise?: number | null
          created_at?: string
          height_mm?: number | null
          id?: string
          image_id?: string | null
          is_active?: boolean
          length_mm?: number | null
          low_stock_threshold?: number
          price_paise?: number | null
          product_id: string
          size: string
          sku: string
          stock_available?: number | null
          stock_on_hand?: number
          stock_reserved?: number
          updated_at?: string
          weight_grams?: number | null
          width_mm?: number | null
        }
        Update: {
          color?: string
          color_hex?: string | null
          compare_at_paise?: number | null
          created_at?: string
          height_mm?: number | null
          id?: string
          image_id?: string | null
          is_active?: boolean
          length_mm?: number | null
          low_stock_threshold?: number
          price_paise?: number | null
          product_id?: string
          size?: string
          sku?: string
          stock_available?: number | null
          stock_on_hand?: number
          stock_reserved?: number
          updated_at?: string
          weight_grams?: number | null
          width_mm?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_image_id_fkey"
            columns: ["image_id"]
            isOneToOne: false
            referencedRelation: "product_images"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          care: string | null
          category_id: string
          compare_at_paise: number | null
          created_at: string
          description: string | null
          fabric: string | null
          fts: unknown
          id: string
          is_featured: boolean
          is_new_arrival: boolean
          name: string
          price_paise: number
          published_at: string | null
          recommended_rank: number
          seo_description: string | null
          seo_title: string | null
          short_description: string | null
          slug: string
          status: Database["public"]["Enums"]["product_status"]
          updated_at: string
        }
        Insert: {
          care?: string | null
          category_id: string
          compare_at_paise?: number | null
          created_at?: string
          description?: string | null
          fabric?: string | null
          fts?: unknown
          id?: string
          is_featured?: boolean
          is_new_arrival?: boolean
          name: string
          price_paise: number
          published_at?: string | null
          recommended_rank?: number
          seo_description?: string | null
          seo_title?: string | null
          short_description?: string | null
          slug: string
          status?: Database["public"]["Enums"]["product_status"]
          updated_at?: string
        }
        Update: {
          care?: string | null
          category_id?: string
          compare_at_paise?: number | null
          created_at?: string
          description?: string | null
          fabric?: string | null
          fts?: unknown
          id?: string
          is_featured?: boolean
          is_new_arrival?: boolean
          name?: string
          price_paise?: number
          published_at?: string | null
          recommended_rank?: number
          seo_description?: string | null
          seo_title?: string | null
          short_description?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["product_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_status: Database["public"]["Enums"]["account_status"]
          created_at: string
          display_name: string | null
          email: string
          email_verified_at: string | null
          id: string
          last_login_at: string | null
          normalized_email: string
          updated_at: string
        }
        Insert: {
          account_status?: Database["public"]["Enums"]["account_status"]
          created_at?: string
          display_name?: string | null
          email: string
          email_verified_at?: string | null
          id: string
          last_login_at?: string | null
          normalized_email: string
          updated_at?: string
        }
        Update: {
          account_status?: Database["public"]["Enums"]["account_status"]
          created_at?: string
          display_name?: string | null
          email?: string
          email_verified_at?: string | null
          id?: string
          last_login_at?: string | null
          normalized_email?: string
          updated_at?: string
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          bucket: string
          hits: number
          window_start: string
        }
        Insert: {
          bucket: string
          hits?: number
          window_start: string
        }
        Update: {
          bucket?: string
          hits?: number
          window_start?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wishlist_items: {
        Row: {
          created_at: string
          product_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          product_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          product_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlist_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wishlist_items_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _cart_find: {
        Args: { _create: boolean; _guest_token: string }
        Returns: string
      }
      _cart_summary: { Args: { _cart: string }; Returns: Json }
      _checkout_compute: {
        Args: {
          _coupon: string
          _method: Database["public"]["Enums"]["payment_method"]
          _uid: string
        }
        Returns: Json
      }
      _order_commit_stock: { Args: { _order: string }; Returns: undefined }
      _order_release: {
        Args: {
          _note: string
          _order: string
          _status: Database["public"]["Enums"]["order_status"]
        }
        Returns: boolean
      }
      adjust_inventory: {
        Args: {
          _delta: number
          _note?: string
          _reason: Database["public"]["Enums"]["inventory_reason"]
          _request_id?: string
          _variant: string
        }
        Returns: number
      }
      assign_role: {
        Args: {
          _request_id?: string
          _role: Database["public"]["Enums"]["app_role"]
          _target: string
        }
        Returns: undefined
      }
      attach_gateway_order: {
        Args: { _gateway_order: string; _order: string }
        Returns: undefined
      }
      cancel_pending_order: { Args: { _order: string }; Returns: boolean }
      cart_add: {
        Args: { _guest_token: string; _qty: number; _variant: string }
        Returns: Json
      }
      cart_clear: { Args: { _guest_token?: string }; Returns: Json }
      cart_get: { Args: { _guest_token?: string }; Returns: Json }
      cart_merge_guest: { Args: { _guest_token: string }; Returns: Json }
      cart_remove: {
        Args: { _guest_token: string; _variant: string }
        Returns: Json
      }
      cart_set_quantity: {
        Args: { _guest_token: string; _qty: number; _variant: string }
        Returns: Json
      }
      catalog_list: {
        Args: {
          p_category?: string
          p_collection?: string
          p_colors?: string[]
          p_featured?: boolean
          p_in_stock?: boolean
          p_limit?: number
          p_max?: number
          p_min?: number
          p_offset?: number
          p_q?: string
          p_sizes?: string[]
          p_sort?: string
        }
        Returns: {
          colors: Json
          compare_at_paise: number
          created_at: string
          hover_image_url: string
          id: string
          image_alt: string
          image_url: string
          in_stock: boolean
          is_featured: boolean
          is_new_arrival: boolean
          name: string
          price_paise: number
          sizes: string[]
          slug: string
          total_count: number
        }[]
      }
      check_rate_limit: {
        Args: { _bucket: string; _limit: number; _window_seconds: number }
        Returns: boolean
      }
      checkout_quote: {
        Args: {
          _coupon?: string
          _method?: Database["public"]["Enums"]["payment_method"]
        }
        Returns: Json
      }
      expire_stale_orders: { Args: never; Returns: number }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      health_ping: { Args: never; Returns: boolean }
      is_catalog_admin: { Args: { _user_id: string }; Returns: boolean }
      is_order_staff: { Args: { _user_id: string }; Returns: boolean }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      mark_order_paid: {
        Args: {
          _amount: number
          _gateway_order: string
          _method: string
          _payment_id: string
          _signature_verified: boolean
        }
        Returns: string
      }
      place_order: {
        Args: {
          _address: string
          _coupon: string
          _idempotency_key: string
          _method: Database["public"]["Enums"]["payment_method"]
        }
        Returns: Json
      }
      record_payment_failure: {
        Args: {
          _amount: number
          _code: string
          _gateway_order: string
          _payment_id: string
          _reason: string
        }
        Returns: undefined
      }
      revoke_role: {
        Args: {
          _request_id?: string
          _role: Database["public"]["Enums"]["app_role"]
          _target: string
        }
        Returns: undefined
      }
      write_audit: {
        Args: {
          _action: string
          _actor: string
          _meta: Json
          _req: string
          _rid: string
          _type: string
        }
        Returns: undefined
      }
    }
    Enums: {
      account_status: "active" | "suspended" | "pending_deletion"
      app_role:
        | "super_admin"
        | "catalog_manager"
        | "order_manager"
        | "support_agent"
        | "customer"
      cart_status: "active" | "merged" | "converted" | "abandoned"
      coupon_type: "percent" | "fixed"
      deletion_status: "pending" | "in_review" | "completed" | "rejected"
      inventory_reason:
        | "initial"
        | "restock"
        | "correction"
        | "damage"
        | "return"
        | "order"
        | "order_cancel"
      order_status:
        | "pending_payment"
        | "confirmed"
        | "processing"
        | "shipped"
        | "delivered"
        | "cancelled"
        | "payment_failed"
        | "expired"
      payment_method: "razorpay" | "cod"
      payment_status:
        | "pending"
        | "paid"
        | "failed"
        | "cod_pending"
        | "cod_collected"
        | "refunded"
        | "needs_review"
      product_status: "draft" | "published" | "archived"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      account_status: ["active", "suspended", "pending_deletion"],
      app_role: [
        "super_admin",
        "catalog_manager",
        "order_manager",
        "support_agent",
        "customer",
      ],
      cart_status: ["active", "merged", "converted", "abandoned"],
      coupon_type: ["percent", "fixed"],
      deletion_status: ["pending", "in_review", "completed", "rejected"],
      inventory_reason: [
        "initial",
        "restock",
        "correction",
        "damage",
        "return",
        "order",
        "order_cancel",
      ],
      order_status: [
        "pending_payment",
        "confirmed",
        "processing",
        "shipped",
        "delivered",
        "cancelled",
        "payment_failed",
        "expired",
      ],
      payment_method: ["razorpay", "cod"],
      payment_status: [
        "pending",
        "paid",
        "failed",
        "cod_pending",
        "cod_collected",
        "refunded",
        "needs_review",
      ],
      product_status: ["draft", "published", "archived"],
    },
  },
} as const
