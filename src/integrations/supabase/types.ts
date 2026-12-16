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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      affiliate_conversions: {
        Row: {
          commission_amount: number | null
          created_at: string
          creator_id: string
          currency: string
          id: string
          order_amount: number | null
          order_reference: string | null
          product_id: string
          state: string
        }
        ComputedFields: never
        Insert: {
          commission_amount?: number | null
          created_at?: string
          creator_id: string
          currency: string
          id?: string
          order_amount?: number | null
          order_reference?: string | null
          product_id: string
          state?: string
        }
        Update: {
          commission_amount?: number | null
          created_at?: string
          creator_id?: string
          currency?: string
          id?: string
          order_amount?: number | null
          order_reference?: string | null
          product_id?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "affiliate_conversions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "affiliate_products"
            referencedColumns: ["id"]
          },
        ]
      }
      affiliate_products: {
        Row: {
          clicks_count: number
          commission_rate: number | null
          created_at: string
          creator_id: string
          currency: string
          id: string
          image_url: string | null
          is_active: boolean
          merchant: string | null
          product_url: string
          title: string
        }
        ComputedFields: never
        Insert: {
          clicks_count?: number
          commission_rate?: number | null
          created_at?: string
          creator_id: string
          currency?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          merchant?: string | null
          product_url: string
          title: string
        }
        Update: {
          clicks_count?: number
          commission_rate?: number | null
          created_at?: string
          creator_id?: string
          currency?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          merchant?: string | null
          product_url?: string
          title?: string
        }
        Relationships: []
      }
      appeals: {
        Row: {
          action_id: string | null
          created_at: string
          id: string
          message: string
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_id?: string | null
          created_at?: string
          id?: string
          message: string
          state?: string
          user_id: string
        }
        Update: {
          action_id?: string | null
          created_at?: string
          id?: string
          message?: string
          state?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "appeals_action_id_fkey"
            columns: ["action_id"]
            isOneToOne: false
            referencedRelation: "moderation_actions"
            referencedColumns: ["id"]
          },
        ]
      }
      aura_cards: {
        Row: {
          aura_type: string
          created_at: string
          headline: string
          id: string
          image_url: string | null
          is_public: boolean
          lines: NonNullable<Json>
          mode: Database["public"]["Enums"]["scan_mode"]
          percentile: number
          public_id: string
          rarity: string
          scan_id: string | null
          score: number
          user_id: string
          visual: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          aura_type: string
          created_at?: string
          headline: string
          id?: string
          image_url?: string | null
          is_public?: boolean
          lines?: NonNullable<Json>
          mode: Database["public"]["Enums"]["scan_mode"]
          percentile: number
          public_id?: string
          rarity: string
          scan_id?: string | null
          score: number
          user_id: string
          visual?: NonNullable<Json>
        }
        Update: {
          aura_type?: string
          created_at?: string
          headline?: string
          id?: string
          image_url?: string | null
          is_public?: boolean
          lines?: NonNullable<Json>
          mode?: Database["public"]["Enums"]["scan_mode"]
          percentile?: number
          public_id?: string
          rarity?: string
          scan_id?: string | null
          score?: number
          user_id?: string
          visual?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "aura_cards_scan_id_fkey"
            columns: ["scan_id"]
            isOneToOne: false
            referencedRelation: "scans"
            referencedColumns: ["id"]
          },
        ]
      }
      aura_streaks: {
        Row: {
          last_day: string | null
          streak: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_day?: string | null
          streak?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          last_day?: string | null
          streak?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      brand_campaigns: {
        Row: {
          brand_name: string
          brand_owner_id: string
          brief: string
          budget_total: number
          countries: string[]
          created_at: string
          currency: string
          deadline: string | null
          id: string
          payout_per_creator: number
          requirements: NonNullable<Json>
          state: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand_name: string
          brand_owner_id: string
          brief?: string
          budget_total: number
          countries?: string[]
          created_at?: string
          currency: string
          deadline?: string | null
          id?: string
          payout_per_creator: number
          requirements?: NonNullable<Json>
          state?: string
          title: string
          updated_at?: string
        }
        Update: {
          brand_name?: string
          brand_owner_id?: string
          brief?: string
          budget_total?: number
          countries?: string[]
          created_at?: string
          currency?: string
          deadline?: string | null
          id?: string
          payout_per_creator?: number
          requirements?: NonNullable<Json>
          state?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      calls: {
        Row: {
          callee_id: string
          caller_id: string
          chat_id: string | null
          created_at: string
          ended_at: string | null
          id: string
          kind: string
          started_at: string | null
          state: string
        }
        ComputedFields: never
        Insert: {
          callee_id: string
          caller_id: string
          chat_id?: string | null
          created_at?: string
          ended_at?: string | null
          id?: string
          kind: string
          started_at?: string | null
          state?: string
        }
        Update: {
          callee_id?: string
          caller_id?: string
          chat_id?: string | null
          created_at?: string
          ended_at?: string | null
          id?: string
          kind?: string
          started_at?: string | null
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "calls_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign_applications: {
        Row: {
          campaign_id: string
          created_at: string
          creator_id: string
          id: string
          pitch: string
          review_notes: string | null
          state: string
          submission_reel_id: string | null
          submission_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          creator_id: string
          id?: string
          pitch?: string
          review_notes?: string | null
          state?: string
          submission_reel_id?: string | null
          submission_url?: string | null
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          creator_id?: string
          id?: string
          pitch?: string
          review_notes?: string | null
          state?: string
          submission_reel_id?: string | null
          submission_url?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_applications_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "brand_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_applications_submission_reel_id_fkey"
            columns: ["submission_reel_id"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_applications_submission_reel_id_fkey"
            columns: ["submission_reel_id"]
            isOneToOne: false
            referencedRelation: "vibing_reels"
            referencedColumns: ["id"]
          },
        ]
      }
      campus_pin_hints: {
        Row: {
          hint: string
          pin_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          hint: string
          pin_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          hint?: string
          pin_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campus_pin_hints_pin_id_fkey"
            columns: ["pin_id"]
            isOneToOne: true
            referencedRelation: "campus_pins"
            referencedColumns: ["id"]
          },
        ]
      }
      campus_pins: {
        Row: {
          created_at: string
          emoji: string
          expires_at: string
          glow: boolean
          hint_price_cents: number | null
          id: string
          lat: number | null
          lng: number | null
          note: string
          user_id: string
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji?: string
          expires_at?: string
          glow?: boolean
          hint_price_cents?: number | null
          id?: string
          lat?: number | null
          lng?: number | null
          note?: string
          user_id: string
          x?: number
          y?: number
        }
        Update: {
          created_at?: string
          emoji?: string
          expires_at?: string
          glow?: boolean
          hint_price_cents?: number | null
          id?: string
          lat?: number | null
          lng?: number | null
          note?: string
          user_id?: string
          x?: number
          y?: number
        }
        Relationships: []
      }
      challenge_submissions: {
        Row: {
          challenge_id: string
          created_at: string
          creator_id: string
          id: string
          notes: string | null
          reel_id: string | null
          state: string
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          created_at?: string
          creator_id: string
          id?: string
          notes?: string | null
          reel_id?: string | null
          state?: string
        }
        Update: {
          challenge_id?: string
          created_at?: string
          creator_id?: string
          id?: string
          notes?: string | null
          reel_id?: string | null
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_submissions_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "creator_challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_submissions_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_submissions_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "vibing_reels"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          attachment: Json | null
          body: string | null
          chat_id: string
          created_at: string
          deleted_at: string | null
          id: string
          media_url: string | null
          reaction: Database["public"]["Enums"]["reaction_key"] | null
          read_at: string | null
          reply_to: string | null
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          attachment?: Json | null
          body?: string | null
          chat_id: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          media_url?: string | null
          reaction?: Database["public"]["Enums"]["reaction_key"] | null
          read_at?: string | null
          reply_to?: string | null
          sender_id: string
        }
        Update: {
          attachment?: Json | null
          body?: string | null
          chat_id?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          media_url?: string | null
          reaction?: Database["public"]["Enums"]["reaction_key"] | null
          read_at?: string | null
          reply_to?: string | null
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_reply_to_fkey"
            columns: ["reply_to"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_participants: {
        Row: {
          chat_id: string
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          joined_at?: string
          user_id: string
        }
        Update: {
          chat_id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_participants_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_preferences: {
        Row: {
          archived: boolean
          chat_id: string
          cleared_at: string | null
          muted: boolean
          pinned_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          chat_id: string
          cleared_at?: string | null
          muted?: boolean
          pinned_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          archived?: boolean
          chat_id?: string
          cleared_at?: string | null
          muted?: boolean
          pinned_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_preferences_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["id"]
          },
        ]
      }
      chats: {
        Row: {
          created_at: string
          created_by: string
          id: string
          kind: string
          last_message_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          kind?: string
          last_message_at?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          kind?: string
          last_message_at?: string | null
        }
        Relationships: []
      }
      country_config: {
        Row: {
          country_code: string
          currencies: string[]
          default_currency: string
          is_enabled: boolean
          min_age: number
          payment_providers: string[]
          payout_providers: string[]
          supported_languages: string[]
          tax_rules: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          country_code: string
          currencies?: string[]
          default_currency?: string
          is_enabled?: boolean
          min_age?: number
          payment_providers?: string[]
          payout_providers?: string[]
          supported_languages?: string[]
          tax_rules?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          country_code?: string
          currencies?: string[]
          default_currency?: string
          is_enabled?: boolean
          min_age?: number
          payment_providers?: string[]
          payout_providers?: string[]
          supported_languages?: string[]
          tax_rules?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      creator_challenges: {
        Row: {
          created_at: string
          created_by: string
          currency: string
          deadline: string | null
          id: string
          is_funded: boolean
          prize_pool: number
          rules: string
          state: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          currency: string
          deadline?: string | null
          id?: string
          is_funded?: boolean
          prize_pool?: number
          rules?: string
          state?: string
          title: string
        }
        Update: {
          created_at?: string
          created_by?: string
          currency?: string
          deadline?: string | null
          id?: string
          is_funded?: boolean
          prize_pool?: number
          rules?: string
          state?: string
          title?: string
        }
        Relationships: []
      }
      creator_earnings: {
        Row: {
          available_at: string | null
          created_at: string
          currency: string
          external_transaction_id: string | null
          gross_amount: number
          id: string
          net_amount: number
          notes: string | null
          platform_fee: number
          reference_id: string | null
          source: Database["public"]["Enums"]["earning_source"]
          state: Database["public"]["Enums"]["earning_state"]
          tax_amount: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          available_at?: string | null
          created_at?: string
          currency: string
          external_transaction_id?: string | null
          gross_amount: number
          id?: string
          net_amount: number
          notes?: string | null
          platform_fee?: number
          reference_id?: string | null
          source: Database["public"]["Enums"]["earning_source"]
          state?: Database["public"]["Enums"]["earning_state"]
          tax_amount?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          available_at?: string | null
          created_at?: string
          currency?: string
          external_transaction_id?: string | null
          gross_amount?: number
          id?: string
          net_amount?: number
          notes?: string | null
          platform_fee?: number
          reference_id?: string | null
          source?: Database["public"]["Enums"]["earning_source"]
          state?: Database["public"]["Enums"]["earning_state"]
          tax_amount?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      creator_payouts: {
        Row: {
          amount: number
          currency: string
          failure_reason: string | null
          id: string
          provider: string | null
          provider_reference: string | null
          requested_at: string
          settled_at: string | null
          state: Database["public"]["Enums"]["payout_state"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          currency: string
          failure_reason?: string | null
          id?: string
          provider?: string | null
          provider_reference?: string | null
          requested_at?: string
          settled_at?: string | null
          state?: Database["public"]["Enums"]["payout_state"]
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          currency?: string
          failure_reason?: string | null
          id?: string
          provider?: string | null
          provider_reference?: string | null
          requested_at?: string
          settled_at?: string | null
          state?: Database["public"]["Enums"]["payout_state"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      creator_profiles: {
        Row: {
          created_at: string
          eligibility_state: string
          fraud_state: string
          is_monetization_enabled: boolean
          payout_country: string | null
          payout_currency: string | null
          payout_method_state: string
          tax_status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          eligibility_state?: string
          fraud_state?: string
          is_monetization_enabled?: boolean
          payout_country?: string | null
          payout_currency?: string | null
          payout_method_state?: string
          tax_status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          eligibility_state?: string
          fraud_state?: string
          is_monetization_enabled?: boolean
          payout_country?: string | null
          payout_currency?: string | null
          payout_method_state?: string
          tax_status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      creator_tiers: {
        Row: {
          benefits: NonNullable<Json>
          created_at: string
          creator_id: string
          currency: string
          id: string
          is_active: boolean
          name: string
          price: number
        }
        ComputedFields: never
        Insert: {
          benefits?: NonNullable<Json>
          created_at?: string
          creator_id: string
          currency: string
          id?: string
          is_active?: boolean
          name: string
          price: number
        }
        Update: {
          benefits?: NonNullable<Json>
          created_at?: string
          creator_id?: string
          currency?: string
          id?: string
          is_active?: boolean
          name?: string
          price?: number
        }
        Relationships: []
      }
      crush_selections: {
        Row: {
          created_at: string
          crush_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          crush_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          crush_id?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      fan_subscriptions: {
        Row: {
          created_at: string
          creator_id: string
          currency: string
          current_period_end: string | null
          fan_id: string
          id: string
          price: number
          provider_subscription_id: string | null
          state: string
          tier_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_id: string
          currency: string
          current_period_end?: string | null
          fan_id: string
          id?: string
          price: number
          provider_subscription_id?: string | null
          state?: string
          tier_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          creator_id?: string
          currency?: string
          current_period_end?: string | null
          fan_id?: string
          id?: string
          price?: number
          provider_subscription_id?: string | null
          state?: string
          tier_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      feature_flags: {
        Row: {
          config: NonNullable<Json>
          countries: string[]
          description: string | null
          is_enabled: boolean
          key: string
          rollout_percentage: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          countries?: string[]
          description?: string | null
          is_enabled?: boolean
          key: string
          rollout_percentage?: number
          updated_at?: string
        }
        Update: {
          config?: NonNullable<Json>
          countries?: string[]
          description?: string | null
          is_enabled?: boolean
          key?: string
          rollout_percentage?: number
          updated_at?: string
        }
        Relationships: []
      }
      feed_reactions: {
        Row: {
          created_at: string
          id: string
          post_id: string
          reaction: Database["public"]["Enums"]["reaction_key"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          reaction: Database["public"]["Enums"]["reaction_key"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          reaction?: Database["public"]["Enums"]["reaction_key"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feed_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "vibe_feed"
            referencedColumns: ["id"]
          },
        ]
      }
      hidden_feed_posts: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "hidden_feed_posts_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "vibe_feed"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_actions: {
        Row: {
          action: string
          affected_user_id: string | null
          created_at: string
          id: string
          moderator_id: string | null
          reason: string | null
          report_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          affected_user_id?: string | null
          created_at?: string
          id?: string
          moderator_id?: string | null
          reason?: string | null
          report_id?: string | null
        }
        Update: {
          action?: string
          affected_user_id?: string | null
          created_at?: string
          id?: string
          moderator_id?: string | null
          reason?: string | null
          report_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "moderation_actions_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          actor_id: string | null
          body: string | null
          category: string
          created_at: string
          id: string
          is_read: boolean
          payload: NonNullable<Json>
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          body?: string | null
          category: string
          created_at?: string
          id?: string
          is_read?: boolean
          payload?: NonNullable<Json>
          title: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          body?: string | null
          category?: string
          created_at?: string
          id?: string
          is_read?: boolean
          payload?: NonNullable<Json>
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      paid_interactions: {
        Row: {
          buyer_id: string | null
          created_at: string
          creator_id: string
          currency: string
          id: string
          kind: string
          payment_id: string | null
          price: number
          scheduled_at: string | null
          state: string
        }
        ComputedFields: never
        Insert: {
          buyer_id?: string | null
          created_at?: string
          creator_id: string
          currency: string
          id?: string
          kind: string
          payment_id?: string | null
          price: number
          scheduled_at?: string | null
          state?: string
        }
        Update: {
          buyer_id?: string | null
          created_at?: string
          creator_id?: string
          currency?: string
          id?: string
          kind?: string
          payment_id?: string | null
          price?: number
          scheduled_at?: string | null
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "paid_interactions_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          currency: string
          failure_reason: string | null
          id: string
          provider: string | null
          provider_payment_id: string | null
          purpose: string
          reference_id: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency: string
          failure_reason?: string | null
          id?: string
          provider?: string | null
          provider_payment_id?: string | null
          purpose: string
          reference_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          failure_reason?: string | null
          id?: string
          provider?: string | null
          provider_payment_id?: string | null
          purpose?: string
          reference_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      post_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "vibe_feed"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string
          country_code: string | null
          created_at: string
          currency: string
          display_name: string
          id: string
          is_private: boolean
          is_verified: boolean
          language: string
          metadata: NonNullable<Json>
          timezone: string
          updated_at: string
          username: string
          vibers_count: number
          vibing_count: number
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string
          country_code?: string | null
          created_at?: string
          currency?: string
          display_name?: string
          id: string
          is_private?: boolean
          is_verified?: boolean
          language?: string
          metadata?: NonNullable<Json>
          timezone?: string
          updated_at?: string
          username: string
          vibers_count?: number
          vibing_count?: number
        }
        Update: {
          avatar_url?: string | null
          bio?: string
          country_code?: string | null
          created_at?: string
          currency?: string
          display_name?: string
          id?: string
          is_private?: boolean
          is_verified?: boolean
          language?: string
          metadata?: NonNullable<Json>
          timezone?: string
          updated_at?: string
          username?: string
          vibers_count?: number
          vibing_count?: number
        }
        Relationships: []
      }
      reel_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          reel_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          reel_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          reel_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reel_comments_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reel_comments_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "vibing_reels"
            referencedColumns: ["id"]
          },
        ]
      }
      reel_fires: {
        Row: {
          created_at: string
          reel_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          reel_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          reel_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reel_fires_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reel_fires_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "vibing_reels"
            referencedColumns: ["id"]
          },
        ]
      }
      reel_reactions: {
        Row: {
          created_at: string
          id: string
          reaction: Database["public"]["Enums"]["reaction_key"]
          reel_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          reaction: Database["public"]["Enums"]["reaction_key"]
          reel_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          reaction?: Database["public"]["Enums"]["reaction_key"]
          reel_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reel_reactions_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reel_reactions_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "vibing_reels"
            referencedColumns: ["id"]
          },
        ]
      }
      reel_shares: {
        Row: {
          channel: string
          created_at: string
          id: string
          reel_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel?: string
          created_at?: string
          id?: string
          reel_id: string
          user_id: string
        }
        Update: {
          channel?: string
          created_at?: string
          id?: string
          reel_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reel_shares_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reel_shares_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "vibing_reels"
            referencedColumns: ["id"]
          },
        ]
      }
      reels: {
        Row: {
          artist_name: string | null
          audio_label: string | null
          audio_preview_url: string | null
          caption: string
          category: string
          cover_art: string | null
          cover_bucket: string
          cover_path: string | null
          created_at: string
          creator_id: string
          duration_seconds: number | null
          hashtags: string[]
          id: string
          is_published: boolean
          is_sponsored: boolean
          media_bucket: string
          moderation_state: string
          song_title: string | null
          tagged_usernames: string[]
          thumbnail_url: string | null
          updated_at: string
          video_path: string | null
          video_url: string | null
          views_count: number
          visibility: string
          watch_seconds: number
        }
        ComputedFields: never
        Insert: {
          artist_name?: string | null
          audio_label?: string | null
          audio_preview_url?: string | null
          caption?: string
          category?: string
          cover_art?: string | null
          cover_bucket?: string
          cover_path?: string | null
          created_at?: string
          creator_id: string
          duration_seconds?: number | null
          hashtags?: string[]
          id?: string
          is_published?: boolean
          is_sponsored?: boolean
          media_bucket?: string
          moderation_state?: string
          song_title?: string | null
          tagged_usernames?: string[]
          thumbnail_url?: string | null
          updated_at?: string
          video_path?: string | null
          video_url?: string | null
          views_count?: number
          visibility?: string
          watch_seconds?: number
        }
        Update: {
          artist_name?: string | null
          audio_label?: string | null
          audio_preview_url?: string | null
          caption?: string
          category?: string
          cover_art?: string | null
          cover_bucket?: string
          cover_path?: string | null
          created_at?: string
          creator_id?: string
          duration_seconds?: number | null
          hashtags?: string[]
          id?: string
          is_published?: boolean
          is_sponsored?: boolean
          media_bucket?: string
          moderation_state?: string
          song_title?: string | null
          tagged_usernames?: string[]
          thumbnail_url?: string | null
          updated_at?: string
          video_path?: string | null
          video_url?: string | null
          views_count?: number
          visibility?: string
          watch_seconds?: number
        }
        Relationships: []
      }
      reports: {
        Row: {
          created_at: string
          details: string | null
          id: string
          reason: string
          reporter_id: string | null
          state: string
          target_id: string | null
          target_kind: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reporter_id?: string | null
          state?: string
          target_id?: string | null
          target_kind: string
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reporter_id?: string | null
          state?: string
          target_id?: string | null
          target_kind?: string
        }
        Relationships: []
      }
      rewarded_ad_views: {
        Row: {
          claimed_at: string | null
          id: string
          started_at: string
          target_id: string
          target_kind: string
          tier: number
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          id?: string
          started_at?: string
          target_id: string
          target_kind: string
          tier: number
          viewer_id: string
        }
        Update: {
          claimed_at?: string | null
          id?: string
          started_at?: string
          target_id?: string
          target_kind?: string
          tier?: number
          viewer_id?: string
        }
        Relationships: []
      }
      saved_feed_posts: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_feed_posts_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "vibe_feed"
            referencedColumns: ["id"]
          },
        ]
      }
      scans: {
        Row: {
          created_at: string
          id: string
          mode: Database["public"]["Enums"]["scan_mode"]
          result: NonNullable<Json>
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          mode: Database["public"]["Enums"]["scan_mode"]
          result?: NonNullable<Json>
          source?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          mode?: Database["public"]["Enums"]["scan_mode"]
          result?: NonNullable<Json>
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      secret_messages: {
        Row: {
          body: string
          created_at: string
          expires_at: string
          hint: string
          id: string
          is_hidden: boolean
          is_read: boolean
          moderation_state: string
          recipient_id: string
          sender_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          expires_at?: string
          hint?: string
          id?: string
          is_hidden?: boolean
          is_read?: boolean
          moderation_state?: string
          recipient_id: string
          sender_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          expires_at?: string
          hint?: string
          id?: string
          is_hidden?: boolean
          is_read?: boolean
          moderation_state?: string
          recipient_id?: string
          sender_id?: string | null
        }
        Relationships: []
      }
      secret_replies: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          message_id: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          message_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          message_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "secret_replies_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "secret_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      social_connections: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
          id: string
          state: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
          id?: string
          state?: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
          id?: string
          state?: string
        }
        Relationships: []
      }
      sponsored_content: {
        Row: {
          advertiser_name: string
          campaign_id: string | null
          created_at: string
          id: string
          is_active: boolean
          label: string
          reel_id: string | null
          target_countries: string[]
        }
        ComputedFields: never
        Insert: {
          advertiser_name: string
          campaign_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string
          reel_id?: string | null
          target_countries?: string[]
        }
        Update: {
          advertiser_name?: string
          campaign_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          label?: string
          reel_id?: string | null
          target_countries?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "sponsored_content_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "brand_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sponsored_content_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "reels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sponsored_content_reel_id_fkey"
            columns: ["reel_id"]
            isOneToOne: false
            referencedRelation: "vibing_reels"
            referencedColumns: ["id"]
          },
        ]
      }
      sponsored_spots: {
        Row: {
          active_until: string | null
          created_at: string
          id: string
          lat: number
          lng: number
          name: string
          offer: string
          owner_id: string
          place_label: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active_until?: string | null
          created_at?: string
          id?: string
          lat: number
          lng: number
          name: string
          offer?: string
          owner_id: string
          place_label?: string
          status?: string
          updated_at?: string
        }
        Update: {
          active_until?: string | null
          created_at?: string
          id?: string
          lat?: number
          lng?: number
          name?: string
          offer?: string
          owner_id?: string
          place_label?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      sponsored_vibes: {
        Row: {
          body: string
          brand_avatar_url: string | null
          brand_name: string
          created_at: string
          cta_label: string | null
          cta_url: string | null
          ends_at: string | null
          id: string
          image_url: string | null
          is_active: boolean
          starts_at: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          brand_avatar_url?: string | null
          brand_name: string
          created_at?: string
          cta_label?: string | null
          cta_url?: string | null
          ends_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          starts_at?: string | null
        }
        Update: {
          body?: string
          brand_avatar_url?: string | null
          brand_name?: string
          created_at?: string
          cta_label?: string | null
          cta_url?: string | null
          ends_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          starts_at?: string | null
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          created_at: string
          currency: string
          current_period_end: string | null
          id: string
          period: string
          plan: string
          price: number
          provider: string | null
          provider_subscription_id: string | null
          state: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean
          created_at?: string
          currency: string
          current_period_end?: string | null
          id?: string
          period: string
          plan: string
          price: number
          provider?: string | null
          provider_subscription_id?: string | null
          state?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean
          created_at?: string
          currency?: string
          current_period_end?: string | null
          id?: string
          period?: string
          plan?: string
          price?: number
          provider?: string | null
          provider_subscription_id?: string | null
          state?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      unlocked_hints: {
        Row: {
          created_at: string
          id: string
          source: string
          target_id: string
          target_kind: string
          tier: number
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          source: string
          target_id: string
          target_kind: string
          tier: number
          viewer_id: string
        }
        Update: {
          created_at?: string
          id?: string
          source?: string
          target_id?: string
          target_kind?: string
          tier?: number
          viewer_id?: string
        }
        Relationships: []
      }
      user_preferences: {
        Row: {
          animation_level: string
          app_language: string
          captions_enabled: boolean
          contact_discovery: boolean
          content_languages: string[]
          created_at: string
          crush_matcher: boolean
          currency_display: string | null
          data_saver: boolean
          email_enabled: boolean
          extras: NonNullable<Json>
          font_scale: number
          haptics: boolean
          in_app_enabled: boolean
          muted_words: string[]
          neon_intensity: number
          notification_preferences: NonNullable<Json>
          personalization: boolean
          push_enabled: boolean
          quiet_hours_end: number | null
          quiet_hours_start: number | null
          read_receipts: boolean
          reduced_motion: boolean
          reel_autoplay: boolean
          region: string | null
          searchable: boolean
          sensitive_content: string
          show_online_status: boolean
          theme: string
          translation_language: string | null
          typing_indicators: boolean
          ui_sounds: boolean
          updated_at: string
          user_id: string
          video_quality: string
          who_can_call: string
          who_can_comment: string
          who_can_message: string
          who_can_send_secrets: string
          who_can_tag: string
          wifi_only_downloads: boolean
        }
        ComputedFields: never
        Insert: {
          animation_level?: string
          app_language?: string
          captions_enabled?: boolean
          contact_discovery?: boolean
          content_languages?: string[]
          created_at?: string
          crush_matcher?: boolean
          currency_display?: string | null
          data_saver?: boolean
          email_enabled?: boolean
          extras?: NonNullable<Json>
          font_scale?: number
          haptics?: boolean
          in_app_enabled?: boolean
          muted_words?: string[]
          neon_intensity?: number
          notification_preferences?: NonNullable<Json>
          personalization?: boolean
          push_enabled?: boolean
          quiet_hours_end?: number | null
          quiet_hours_start?: number | null
          read_receipts?: boolean
          reduced_motion?: boolean
          reel_autoplay?: boolean
          region?: string | null
          searchable?: boolean
          sensitive_content?: string
          show_online_status?: boolean
          theme?: string
          translation_language?: string | null
          typing_indicators?: boolean
          ui_sounds?: boolean
          updated_at?: string
          user_id: string
          video_quality?: string
          who_can_call?: string
          who_can_comment?: string
          who_can_message?: string
          who_can_send_secrets?: string
          who_can_tag?: string
          wifi_only_downloads?: boolean
        }
        Update: {
          animation_level?: string
          app_language?: string
          captions_enabled?: boolean
          contact_discovery?: boolean
          content_languages?: string[]
          created_at?: string
          crush_matcher?: boolean
          currency_display?: string | null
          data_saver?: boolean
          email_enabled?: boolean
          extras?: NonNullable<Json>
          font_scale?: number
          haptics?: boolean
          in_app_enabled?: boolean
          muted_words?: string[]
          neon_intensity?: number
          notification_preferences?: NonNullable<Json>
          personalization?: boolean
          push_enabled?: boolean
          quiet_hours_end?: number | null
          quiet_hours_start?: number | null
          read_receipts?: boolean
          reduced_motion?: boolean
          reel_autoplay?: boolean
          region?: string | null
          searchable?: boolean
          sensitive_content?: string
          show_online_status?: boolean
          theme?: string
          translation_language?: string | null
          typing_indicators?: boolean
          ui_sounds?: boolean
          updated_at?: string
          user_id?: string
          video_quality?: string
          who_can_call?: string
          who_can_comment?: string
          who_can_message?: string
          who_can_send_secrets?: string
          who_can_tag?: string
          wifi_only_downloads?: boolean
        }
        Relationships: []
      }
      user_restrictions: {
        Row: {
          created_at: string
          id: string
          kind: string
          target_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          target_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          target_id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      verification_requests: {
        Row: {
          created_at: string
          document_kind: string | null
          document_url: string | null
          id: string
          legal_name: string | null
          review_notes: string | null
          state: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_kind?: string | null
          document_url?: string | null
          id?: string
          legal_name?: string | null
          review_notes?: string | null
          state?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          document_kind?: string | null
          document_url?: string | null
          id?: string
          legal_name?: string | null
          review_notes?: string | null
          state?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      vibe_feed: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          image_url: string | null
          is_anonymous: boolean
          media_bucket: string | null
          media_path: string | null
          moderation_state: string
          public_author_id: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_anonymous?: boolean
          media_bucket?: string | null
          media_path?: string | null
          moderation_state?: string
          public_author_id?: never
          video_url?: string | null
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          image_url?: string | null
          is_anonymous?: boolean
          media_bucket?: string | null
          media_path?: string | null
          moderation_state?: string
          public_author_id?: never
          video_url?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      vibing_reels: {
        Row: {
          artist_name: string | null
          audio_label: string | null
          audio_preview_url: string | null
          caption: string | null
          category: string | null
          cover_art: string | null
          cover_bucket: string | null
          cover_path: string | null
          created_at: string | null
          creator_id: string | null
          duration_seconds: number | null
          hashtags: string[] | null
          id: string | null
          is_published: boolean | null
          is_sponsored: boolean | null
          media_bucket: string | null
          moderation_state: string | null
          song_title: string | null
          tagged_usernames: string[] | null
          thumbnail_url: string | null
          updated_at: string | null
          video_path: string | null
          video_url: string | null
          views_count: number | null
          visibility: string | null
          watch_seconds: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      block_secret_sender: { Args: { _message_id: string }; Returns: undefined }
      bump_aura_streak: { Args: { _day: string }; Returns: number }
      can_read_secret_reply: { Args: { _message_id: string }; Returns: boolean }
      claim_rewarded_ad: { Args: { _view: string }; Returns: undefined }
      contains_blocked_words: { Args: { _text: string }; Returns: boolean }
      creator_usd_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      feed_reaction_counts: {
        Args: { _post_ids: string[] }
        Returns: {
          post_id: string
          reaction: Database["public"]["Enums"]["reaction_key"]
          total: number
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      hint_sender: { Args: { _kind: string; _target: string }; Returns: string }
      is_chat_member: {
        Args: { _chat_id: string; _user_id: string }
        Returns: boolean
      }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
      mark_chat_read: { Args: { _chat_id: string }; Returns: undefined }
      my_feed_post_ids: { Args: { _post_ids: string[] }; Returns: string[] }
      profile_posts: {
        Args: { _user_id: string }
        Returns: {
          body: string
          created_at: string
          id: string
          image_url: string
          media_bucket: string
          media_path: string
          video_url: string
        }[]
      }
      reel_comment_counts: {
        Args: { _reel_ids: string[] }
        Returns: {
          comments: number
          reel_id: string
        }[]
      }
      reel_engagement_counts: {
        Args: { _reel_ids: string[] }
        Returns: {
          fires: number
          reel_id: string
          shares: number
        }[]
      }
      reel_like_counts: {
        Args: { _reel_ids: string[] }
        Returns: {
          likes: number
          reel_id: string
        }[]
      }
      reveal_hints: { Args: { _kind: string; _target: string }; Returns: Json }
      save_campus_pin: {
        Args: {
          _emoji: string
          _hint?: string
          _hint_price_cents?: number
          _lat: number
          _lng: number
          _note: string
        }
        Returns: string
      }
      save_sponsored_spot: {
        Args: {
          _lat: number
          _lng: number
          _name: string
          _offer: string
          _place_label: string
        }
        Returns: string
      }
      start_direct_chat: { Args: { _username: string }; Returns: string }
      start_rewarded_ad: {
        Args: { _kind: string; _target: string; _tier: number }
        Returns: string
      }
      vibe_list: {
        Args: { _kind: string; _user_id: string }
        Returns: {
          avatar_url: string
          display_name: string
          id: string
          is_verified: boolean
          username: string
        }[]
      }
      visible_reel_ids: { Args: { _ids: string[] }; Returns: string[] }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
      earning_source:
        | "reel_revenue_share"
        | "brand_mission"
        | "affiliate"
        | "fan_subscription"
        | "paid_interaction"
        | "challenge"
        | "sponsored"
      earning_state: "pending" | "available" | "paid" | "failed" | "reversed"
      payout_state: "requested" | "processing" | "paid" | "failed" | "cancelled"
      reaction_key: "vibe" | "curious" | "savage" | "lol"
      scan_mode: "secrets" | "love" | "future"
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
      app_role: ["admin", "moderator", "user"],
      earning_source: [
        "reel_revenue_share",
        "brand_mission",
        "affiliate",
        "fan_subscription",
        "paid_interaction",
        "challenge",
        "sponsored",
      ],
      earning_state: ["pending", "available", "paid", "failed", "reversed"],
      payout_state: ["requested", "processing", "paid", "failed", "cancelled"],
      reaction_key: ["vibe", "curious", "savage", "lol"],
      scan_mode: ["secrets", "love", "future"],
    },
  },
} as const
