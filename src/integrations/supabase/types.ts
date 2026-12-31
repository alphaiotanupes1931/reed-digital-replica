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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      accountant_clients: {
        Row: {
          accepted_at: string | null
          accountant_user_id: string
          client_user_id: string
          created_at: string
          id: string
          requested_at: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accountant_user_id: string
          client_user_id: string
          created_at?: string
          id?: string
          requested_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accountant_user_id?: string
          client_user_id?: string
          created_at?: string
          id?: string
          requested_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      accountant_invites: {
        Row: {
          accepted_at: string | null
          accountant_user_id: string | null
          created_at: string
          email: string
          id: string
          invite_token: string
          owner_user_id: string
          revoked_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accountant_user_id?: string | null
          created_at?: string
          email: string
          id?: string
          invite_token: string
          owner_user_id: string
          revoked_at?: string | null
          updated_at?: string
        }
        Update: {
          accepted_at?: string | null
          accountant_user_id?: string | null
          created_at?: string
          email?: string
          id?: string
          invite_token?: string
          owner_user_id?: string
          revoked_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      accountant_settings: {
        Row: {
          created_at: string
          id: string
          owner_user_id: string
          published: boolean
          share_passcode_hash: string | null
          share_token: string | null
          show_bills: boolean
          show_invoices: boolean
          show_notes: boolean
          show_taxes: boolean
          show_writeoffs: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          owner_user_id: string
          published?: boolean
          share_passcode_hash?: string | null
          share_token?: string | null
          show_bills?: boolean
          show_invoices?: boolean
          show_notes?: boolean
          show_taxes?: boolean
          show_writeoffs?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          owner_user_id?: string
          published?: boolean
          share_passcode_hash?: string | null
          share_token?: string | null
          show_bills?: boolean
          show_invoices?: boolean
          show_notes?: boolean
          show_taxes?: boolean
          show_writeoffs?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      bank_transactions: {
        Row: {
          account_id: string | null
          amount: number
          category: string | null
          created_at: string
          id: string
          is_write_off: boolean | null
          iso_currency_code: string | null
          merchant_name: string | null
          name: string
          owner_user_id: string
          pending: boolean
          plaid_item_id: string | null
          reviewed_at: string | null
          transaction_id: string
          txn_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount: number
          category?: string | null
          created_at?: string
          id?: string
          is_write_off?: boolean | null
          iso_currency_code?: string | null
          merchant_name?: string | null
          name: string
          owner_user_id: string
          pending?: boolean
          plaid_item_id?: string | null
          reviewed_at?: string | null
          transaction_id: string
          txn_date: string
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          amount?: number
          category?: string | null
          created_at?: string
          id?: string
          is_write_off?: boolean | null
          iso_currency_code?: string | null
          merchant_name?: string | null
          name?: string
          owner_user_id?: string
          pending?: boolean
          plaid_item_id?: string | null
          reviewed_at?: string | null
          transaction_id?: string
          txn_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_transactions_plaid_item_id_fkey"
            columns: ["plaid_item_id"]
            isOneToOne: false
            referencedRelation: "plaid_items"
            referencedColumns: ["id"]
          },
        ]
      }
      client_files: {
        Row: {
          client_id: string
          created_at: string
          id: string
          name: string
          owner_user_id: string
          path: string
          size_bytes: number
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          name: string
          owner_user_id: string
          path: string
          size_bytes?: number
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          name?: string
          owner_user_id?: string
          path?: string
          size_bytes?: number
        }
        Relationships: [
          {
            foreignKeyName: "client_files_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_messages: {
        Row: {
          author: string
          body: string
          client_id: string
          created_at: string
          id: string
          owner_user_id: string
          read_at: string | null
        }
        ComputedFields: never
        Insert: {
          author: string
          body: string
          client_id: string
          created_at?: string
          id?: string
          owner_user_id: string
          read_at?: string | null
        }
        Update: {
          author?: string
          body?: string
          client_id?: string
          created_at?: string
          id?: string
          owner_user_id?: string
          read_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_messages_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_questions: {
        Row: {
          answer: string | null
          answered_at: string | null
          client_id: string
          created_at: string
          id: string
          owner_user_id: string
          question: string
        }
        ComputedFields: never
        Insert: {
          answer?: string | null
          answered_at?: string | null
          client_id: string
          created_at?: string
          id?: string
          owner_user_id: string
          question: string
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          client_id?: string
          created_at?: string
          id?: string
          owner_user_id?: string
          question?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_questions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          company_name: string
          contract_hidden: boolean
          contract_signed_at: string | null
          contract_signed_name: string | null
          contract_text: string | null
          created_at: string
          email: string
          id: string
          maintenance_plan: string | null
          notes: string | null
          owner_name: string | null
          owner_user_id: string | null
          phases: NonNullable<Json>
          phone: string | null
          portal_token: string
          project_build_cost: string | null
          project_estimated_total: string | null
          project_maintenance_cost: string | null
          project_type: string | null
          removed_at: string | null
          scope_of_work: string | null
          sow_comments: NonNullable<Json>
          sow_hidden: boolean
          sow_status: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          company_name: string
          contract_hidden?: boolean
          contract_signed_at?: string | null
          contract_signed_name?: string | null
          contract_text?: string | null
          created_at?: string
          email: string
          id?: string
          maintenance_plan?: string | null
          notes?: string | null
          owner_name?: string | null
          owner_user_id?: string | null
          phases?: NonNullable<Json>
          phone?: string | null
          portal_token?: string
          project_build_cost?: string | null
          project_estimated_total?: string | null
          project_maintenance_cost?: string | null
          project_type?: string | null
          removed_at?: string | null
          scope_of_work?: string | null
          sow_comments?: NonNullable<Json>
          sow_hidden?: boolean
          sow_status?: string
        }
        Update: {
          address?: string | null
          company_name?: string
          contract_hidden?: boolean
          contract_signed_at?: string | null
          contract_signed_name?: string | null
          contract_text?: string | null
          created_at?: string
          email?: string
          id?: string
          maintenance_plan?: string | null
          notes?: string | null
          owner_name?: string | null
          owner_user_id?: string | null
          phases?: NonNullable<Json>
          phone?: string | null
          portal_token?: string
          project_build_cost?: string | null
          project_estimated_total?: string | null
          project_maintenance_cost?: string | null
          project_type?: string | null
          removed_at?: string | null
          scope_of_work?: string | null
          sow_comments?: NonNullable<Json>
          sow_hidden?: boolean
          sow_status?: string
        }
        Relationships: []
      }
      daily_notes: {
        Row: {
          content: string
          created_at: string
          id: string
          note_date: string
          note_type: string
          owner_user_id: string | null
          pinned: boolean
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          note_date?: string
          note_type?: string
          owner_user_id?: string | null
          pinned?: boolean
          title?: string | null
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          note_date?: string
          note_type?: string
          owner_user_id?: string | null
          pinned?: boolean
          title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      entry_payments: {
        Row: {
          amount: number
          bill_id: string | null
          id: string
          income_id: string | null
          month: string
          owner_user_id: string
          paid_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          bill_id?: string | null
          id?: string
          income_id?: string | null
          month: string
          owner_user_id: string
          paid_at?: string
        }
        Update: {
          amount?: number
          bill_id?: string | null
          id?: string
          income_id?: string | null
          month?: string
          owner_user_id?: string
          paid_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "entry_payments_bill_id_fkey"
            columns: ["bill_id"]
            isOneToOne: false
            referencedRelation: "monthly_bills"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entry_payments_income_id_fkey"
            columns: ["income_id"]
            isOneToOne: false
            referencedRelation: "extra_income"
            referencedColumns: ["id"]
          },
        ]
      }
      estimates: {
        Row: {
          client_id: string
          created_at: string
          discount: number
          estimate_number: string | null
          id: string
          invoice_id: string | null
          issue_date: string
          line_items: NonNullable<Json>
          message: string | null
          owner_user_id: string
          price: number
          responded_at: string | null
          service: string
          share_token: string
          status: string
          tax_rate: number
          updated_at: string
          valid_until: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          discount?: number
          estimate_number?: string | null
          id?: string
          invoice_id?: string | null
          issue_date?: string
          line_items?: NonNullable<Json>
          message?: string | null
          owner_user_id: string
          price?: number
          responded_at?: string | null
          service: string
          share_token?: string
          status?: string
          tax_rate?: number
          updated_at?: string
          valid_until: string
        }
        Update: {
          client_id?: string
          created_at?: string
          discount?: number
          estimate_number?: string | null
          id?: string
          invoice_id?: string | null
          issue_date?: string
          line_items?: NonNullable<Json>
          message?: string | null
          owner_user_id?: string
          price?: number
          responded_at?: string | null
          service?: string
          share_token?: string
          status?: string
          tax_rate?: number
          updated_at?: string
          valid_until?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimates_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estimates_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      extra_income: {
        Row: {
          category: string
          created_at: string
          due_date: string | null
          ends_on: string | null
          hidden: boolean
          id: string
          item_category: string
          notes: string | null
          owner_user_id: string | null
          price: number
          receipt_name: string | null
          receipt_path: string | null
          recurring: boolean
          side: string | null
          source: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          due_date?: string | null
          ends_on?: string | null
          hidden?: boolean
          id?: string
          item_category?: string
          notes?: string | null
          owner_user_id?: string | null
          price?: number
          receipt_name?: string | null
          receipt_path?: string | null
          recurring?: boolean
          side?: string | null
          source: string
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          due_date?: string | null
          ends_on?: string | null
          hidden?: boolean
          id?: string
          item_category?: string
          notes?: string | null
          owner_user_id?: string | null
          price?: number
          receipt_name?: string | null
          receipt_path?: string | null
          recurring?: boolean
          side?: string | null
          source?: string
          updated_at?: string
        }
        Relationships: []
      }
      goals: {
        Row: {
          completed: boolean
          completed_at: string | null
          created_at: string
          description: string | null
          id: string
          owner_user_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          description?: string | null
          id?: string
          owner_user_id?: string | null
          title: string
        }
        Update: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          description?: string | null
          id?: string
          owner_user_id?: string | null
          title?: string
        }
        Relationships: []
      }
      invoice_payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          invoice_id: string
          owner_user_id: string
          paid_on: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          invoice_id: string
          owner_user_id: string
          paid_on: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          invoice_id?: string
          owner_user_id?: string
          paid_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount_paid: number
          client_id: string
          created_at: string
          deactivated: boolean
          deliverables: Json | null
          deposit_amount: number | null
          deposit_due_date: string | null
          deposit_paid: boolean
          deposit_required: boolean
          discount: number
          due_date: string
          hidden_from_client: boolean
          id: string
          invoice_number: string | null
          issue_date: string | null
          last_reminder_at: string | null
          line_items: NonNullable<Json>
          message: string | null
          owner_user_id: string | null
          paid_at: string | null
          payment_method: string
          payment_plan: string
          payment_type: string
          plan_end_date: string | null
          plan_monthly_amount: number | null
          plan_months: number | null
          plan_start_date: string | null
          price: number
          repeat_day: number | null
          repeat_monthly: boolean
          service: string
          share_token: string
          status: Database["public"]["Enums"]["invoice_status"]
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          stripe_subscription_id: string | null
          tax_excluded: boolean
          tax_rate: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          client_id: string
          created_at?: string
          deactivated?: boolean
          deliverables?: Json | null
          deposit_amount?: number | null
          deposit_due_date?: string | null
          deposit_paid?: boolean
          deposit_required?: boolean
          discount?: number
          due_date: string
          hidden_from_client?: boolean
          id?: string
          invoice_number?: string | null
          issue_date?: string | null
          last_reminder_at?: string | null
          line_items?: NonNullable<Json>
          message?: string | null
          owner_user_id?: string | null
          paid_at?: string | null
          payment_method?: string
          payment_plan?: string
          payment_type?: string
          plan_end_date?: string | null
          plan_monthly_amount?: number | null
          plan_months?: number | null
          plan_start_date?: string | null
          price: number
          repeat_day?: number | null
          repeat_monthly?: boolean
          service: string
          share_token?: string
          status?: Database["public"]["Enums"]["invoice_status"]
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_subscription_id?: string | null
          tax_excluded?: boolean
          tax_rate?: number
          updated_at?: string
        }
        Update: {
          amount_paid?: number
          client_id?: string
          created_at?: string
          deactivated?: boolean
          deliverables?: Json | null
          deposit_amount?: number | null
          deposit_due_date?: string | null
          deposit_paid?: boolean
          deposit_required?: boolean
          discount?: number
          due_date?: string
          hidden_from_client?: boolean
          id?: string
          invoice_number?: string | null
          issue_date?: string | null
          last_reminder_at?: string | null
          line_items?: NonNullable<Json>
          message?: string | null
          owner_user_id?: string | null
          paid_at?: string | null
          payment_method?: string
          payment_plan?: string
          payment_type?: string
          plan_end_date?: string | null
          plan_monthly_amount?: number | null
          plan_months?: number | null
          plan_start_date?: string | null
          price?: number
          repeat_day?: number | null
          repeat_monthly?: boolean
          service?: string
          share_token?: string
          status?: Database["public"]["Enums"]["invoice_status"]
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_subscription_id?: string | null
          tax_excluded?: boolean
          tax_rate?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      month_closes: {
        Row: {
          closed_at: string
          created_at: string
          id: string
          month: number
          owner_user_id: string
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          closed_at?: string
          created_at?: string
          id?: string
          month: number
          owner_user_id: string
          updated_at?: string
          year: number
        }
        Update: {
          closed_at?: string
          created_at?: string
          id?: string
          month?: number
          owner_user_id?: string
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      monthly_bills: {
        Row: {
          category: string
          company_name: string
          created_at: string
          due_date: string | null
          ends_on: string | null
          hidden: boolean
          id: string
          makes_money: boolean
          need: boolean
          notes: string | null
          other_reason: string | null
          owner_user_id: string | null
          price: number
          receipt_name: string | null
          receipt_path: string | null
          recurring: boolean
          saves_money: boolean
          saves_time: boolean
          side: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          company_name: string
          created_at?: string
          due_date?: string | null
          ends_on?: string | null
          hidden?: boolean
          id?: string
          makes_money?: boolean
          need?: boolean
          notes?: string | null
          other_reason?: string | null
          owner_user_id?: string | null
          price?: number
          receipt_name?: string | null
          receipt_path?: string | null
          recurring?: boolean
          saves_money?: boolean
          saves_time?: boolean
          side?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          company_name?: string
          created_at?: string
          due_date?: string | null
          ends_on?: string | null
          hidden?: boolean
          id?: string
          makes_money?: boolean
          need?: boolean
          notes?: string | null
          other_reason?: string | null
          owner_user_id?: string | null
          price?: number
          receipt_name?: string | null
          receipt_path?: string | null
          recurring?: boolean
          saves_money?: boolean
          saves_time?: boolean
          side?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      plaid_items: {
        Row: {
          access_token: string
          created_at: string
          cursor: string | null
          id: string
          institution_name: string | null
          item_id: string
          last_synced_at: string | null
          owner_user_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          created_at?: string
          cursor?: string | null
          id?: string
          institution_name?: string | null
          item_id: string
          last_synced_at?: string | null
          owner_user_id: string
          updated_at?: string
        }
        Update: {
          access_token?: string
          created_at?: string
          cursor?: string | null
          id?: string
          institution_name?: string | null
          item_id?: string
          last_synced_at?: string | null
          owner_user_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      planner_tasks: {
        Row: {
          completed: boolean
          completed_at: string | null
          created_at: string
          id: string
          owner_user_id: string
          repeat: string | null
          repeat_from: string | null
          task_date: string
          task_time: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          id?: string
          owner_user_id: string
          repeat?: string | null
          repeat_from?: string | null
          task_date: string
          task_time?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          completed?: boolean
          completed_at?: string | null
          created_at?: string
          id?: string
          owner_user_id?: string
          repeat?: string | null
          repeat_from?: string | null
          task_date?: string
          task_time?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          account_type: Database["public"]["Enums"]["account_type"]
          accountant_email: string | null
          accountant_id: string | null
          accountant_name: string | null
          birthdate: string | null
          business_address: string | null
          business_email: string | null
          business_id: string | null
          business_name: string | null
          business_phone: string | null
          cashapp_handle: string | null
          created_at: string
          full_name: string | null
          id: string
          last_accountant_notified_at: string | null
          linked_accountant_id: string | null
          logo_url: string | null
          monthly_income_goal: number | null
          onboarded: boolean
          payment_methods: string[]
          phone: string | null
          primary_goal: string | null
          recovery_setup_complete: boolean
          referral_source: string | null
          role: string | null
          security_answer_1_hash: string | null
          security_answer_2_hash: string | null
          security_question_1: string | null
          security_question_2: string | null
          stripe_customer_id: string | null
          stripe_income_choice: string | null
          stripe_income_connected_at: string | null
          stripe_income_key: string | null
          stripe_income_last_synced_at: string | null
          stripe_secret_key: string | null
          subscribed: boolean
          tax_season_notified_year: number | null
          updated_at: string
          user_id: string
          zelle_handle: string | null
        }
        ComputedFields: never
        Insert: {
          account_type?: Database["public"]["Enums"]["account_type"]
          accountant_email?: string | null
          accountant_id?: string | null
          accountant_name?: string | null
          birthdate?: string | null
          business_address?: string | null
          business_email?: string | null
          business_id?: string | null
          business_name?: string | null
          business_phone?: string | null
          cashapp_handle?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          last_accountant_notified_at?: string | null
          linked_accountant_id?: string | null
          logo_url?: string | null
          monthly_income_goal?: number | null
          onboarded?: boolean
          payment_methods?: string[]
          phone?: string | null
          primary_goal?: string | null
          recovery_setup_complete?: boolean
          referral_source?: string | null
          role?: string | null
          security_answer_1_hash?: string | null
          security_answer_2_hash?: string | null
          security_question_1?: string | null
          security_question_2?: string | null
          stripe_customer_id?: string | null
          stripe_income_choice?: string | null
          stripe_income_connected_at?: string | null
          stripe_income_key?: string | null
          stripe_income_last_synced_at?: string | null
          stripe_secret_key?: string | null
          subscribed?: boolean
          tax_season_notified_year?: number | null
          updated_at?: string
          user_id: string
          zelle_handle?: string | null
        }
        Update: {
          account_type?: Database["public"]["Enums"]["account_type"]
          accountant_email?: string | null
          accountant_id?: string | null
          accountant_name?: string | null
          birthdate?: string | null
          business_address?: string | null
          business_email?: string | null
          business_id?: string | null
          business_name?: string | null
          business_phone?: string | null
          cashapp_handle?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          last_accountant_notified_at?: string | null
          linked_accountant_id?: string | null
          logo_url?: string | null
          monthly_income_goal?: number | null
          onboarded?: boolean
          payment_methods?: string[]
          phone?: string | null
          primary_goal?: string | null
          recovery_setup_complete?: boolean
          referral_source?: string | null
          role?: string | null
          security_answer_1_hash?: string | null
          security_answer_2_hash?: string | null
          security_question_1?: string | null
          security_question_2?: string | null
          stripe_customer_id?: string | null
          stripe_income_choice?: string | null
          stripe_income_connected_at?: string | null
          stripe_income_key?: string | null
          stripe_income_last_synced_at?: string | null
          stripe_secret_key?: string | null
          subscribed?: boolean
          tax_season_notified_year?: number | null
          updated_at?: string
          user_id?: string
          zelle_handle?: string | null
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      system_notifications: {
        Row: {
          body: string | null
          created_at: string
          cta_url: string | null
          dismissed_at: string | null
          id: string
          kind: string
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          cta_url?: string | null
          dismissed_at?: string | null
          id?: string
          kind: string
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          cta_url?: string | null
          dismissed_at?: string | null
          id?: string
          kind?: string
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      tax_expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          description: string
          entry_date: string
          id: string
          owner_user_id: string
          receipt_name: string | null
          receipt_note: string | null
          receipt_path: string | null
          source_key: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          category?: string
          created_at?: string
          description: string
          entry_date?: string
          id?: string
          owner_user_id: string
          receipt_name?: string | null
          receipt_note?: string | null
          receipt_path?: string | null
          source_key?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          description?: string
          entry_date?: string
          id?: string
          owner_user_id?: string
          receipt_name?: string | null
          receipt_note?: string | null
          receipt_path?: string | null
          source_key?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      tax_income_entries: {
        Row: {
          amount: number
          created_at: string
          date_precision: string
          entry_date: string
          id: string
          invoice_id: string | null
          notes: string | null
          owner_user_id: string
          source: string
          stripe_charge_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          date_precision?: string
          entry_date?: string
          id?: string
          invoice_id?: string | null
          notes?: string | null
          owner_user_id: string
          source: string
          stripe_charge_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          date_precision?: string
          entry_date?: string
          id?: string
          invoice_id?: string | null
          notes?: string | null
          owner_user_id?: string
          source?: string
          stripe_charge_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      tax_mileage_entries: {
        Row: {
          created_at: string
          entry_date: string
          gas_amount: number
          id: string
          miles: number
          owner_user_id: string
          purpose: string
          updated_at: string
          vehicle: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_date?: string
          gas_amount?: number
          id?: string
          miles?: number
          owner_user_id: string
          purpose: string
          updated_at?: string
          vehicle?: string | null
        }
        Update: {
          created_at?: string
          entry_date?: string
          gas_amount?: number
          id?: string
          miles?: number
          owner_user_id?: string
          purpose?: string
          updated_at?: string
          vehicle?: string | null
        }
        Relationships: []
      }
      tax_reminders: {
        Row: {
          amount: number
          created_at: string
          due_date: string | null
          id: string
          notes: string | null
          owner_user_id: string | null
          paid: boolean
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          due_date?: string | null
          id?: string
          notes?: string | null
          owner_user_id?: string | null
          paid?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          due_date?: string | null
          id?: string
          notes?: string | null
          owner_user_id?: string | null
          paid?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      tax_w2_documents: {
        Row: {
          created_at: string
          employer: string
          file_name: string
          file_path: string
          id: string
          mime_type: string | null
          notes: string | null
          owner_user_id: string
          size_bytes: number | null
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employer: string
          file_name: string
          file_path: string
          id?: string
          mime_type?: string | null
          notes?: string | null
          owner_user_id: string
          size_bytes?: number | null
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          employer?: string
          file_name?: string
          file_path?: string
          id?: string
          mime_type?: string | null
          notes?: string | null
          owner_user_id?: string
          size_bytes?: number | null
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      tax_w2_entries: {
        Row: {
          created_at: string
          employer: string
          federal_withheld: number
          gross_wages: number
          id: string
          notes: string | null
          owner_user_id: string
          state_withheld: number
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employer: string
          federal_withheld?: number
          gross_wages?: number
          id?: string
          notes?: string | null
          owner_user_id: string
          state_withheld?: number
          updated_at?: string
          year?: number
        }
        Update: {
          created_at?: string
          employer?: string
          federal_withheld?: number
          gross_wages?: number
          id?: string
          notes?: string | null
          owner_user_id?: string
          state_withheld?: number
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      answer_estimate: {
        Args: { p_accept: boolean; p_token: string }
        Returns: undefined
      }
      client_page_answer: {
        Args: { p_answer: string; p_question: string; p_token: string }
        Returns: undefined
      }
      client_page_message: {
        Args: { p_body: string; p_token: string }
        Returns: undefined
      }
      client_page_sign: {
        Args: { p_name: string; p_token: string }
        Returns: undefined
      }
      connect_accountant_by_id: {
        Args: { _accountant_id: string }
        Returns: string
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      estimate_to_invoice: {
        Args: { _id: string; _methods: string; _today: string }
        Returns: string
      }
      gen_accountant_id: { Args: Record<PropertyKey, never>; Returns: string }
      gen_business_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_client_page: { Args: { p_token: string }; Returns: Json }
      get_portal_client: {
        Args: { p_email: string; p_owner: string }
        Returns: {
          company_name: string
          contract_hidden: boolean
          contract_signed_at: string
          contract_signed_name: string
          contract_text: string
          email: string
          id: string
          owner_name: string
        }[]
      }
      get_portal_invoices: {
        Args: { p_email: string; p_owner: string }
        Returns: Json
      }
      get_shared_estimate: { Args: { p_token: string }; Returns: Json }
      get_shared_invoice: { Args: { p_token: string }; Returns: Json }
      invoice_business: { Args: { _owner: string }; Returns: Json }
      linked_profile_names: {
        Args: Record<PropertyKey, never>
        Returns: {
          business_name: string
          full_name: string
          user_id: string
        }[]
      }
      list_businesses: {
        Args: Record<PropertyKey, never>
        Returns: {
          business_name: string
          cashapp_handle: string
          has_stripe: boolean
          owner_name: string
          payment_methods: string[]
          user_id: string
          zelle_handle: string
        }[]
      }
      lookup_business_by_code: {
        Args: { p_code: string }
        Returns: {
          business_name: string
          cashapp_handle: string
          has_stripe: boolean
          owner_name: string
          payment_methods: string[]
          user_id: string
          zelle_handle: string
        }[]
      }
      make_repeat_invoices: { Args: { _today: string }; Returns: number }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      notify_my_accountant: { Args: { _message?: string }; Returns: undefined }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      reset_section: {
        Args: { _section: string; _tz?: string }
        Returns: undefined
      }
      sync_invoice_income: { Args: { _tz?: string }; Returns: undefined }
      tell_owner: {
        Args: {
          _body: string
          _kind: string
          _owner: string
          _title: string
          _url: string
        }
        Returns: undefined
      }
    }
    Enums: {
      account_type: "owner" | "accountant"
      invoice_status: "draft" | "approved" | "sent" | "paid"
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
      account_type: ["owner", "accountant"],
      invoice_status: ["draft", "approved", "sent", "paid"],
    },
  },
} as const
