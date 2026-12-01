/**
 * Tipe TypeScript skema database Supabase PostgreSQL (profiles, products, orders, order_items, payments, inventory_logs, point_ledger, shu_periods, shu_distributions, membership_requests).
 */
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
      inventory_logs: {
        Row: {
          actor_id: string | null
          change_qty: number
          created_at: string
          id: string
          note: string | null
          product_id: string
          reason: string
          stock_after: number
        }
        Insert: {
          actor_id?: string | null
          change_qty: number
          created_at?: string
          id?: string
          note?: string | null
          product_id: string
          reason: string
          stock_after: number
        }
        Update: {
          actor_id?: string | null
          change_qty?: number
          created_at?: string
          id?: string
          note?: string | null
          product_id?: string
          reason?: string
          stock_after?: number
        }
        Relationships: [
          {
            foreignKeyName: "inventory_logs_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_logs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          id: string
          is_preorder: boolean
          order_id: string
          product_id: string | null
          product_name: string
          product_sku: string
          quantity: number
          subtotal: number
          unit_price: number
          variant_label: string | null
        }
        Insert: {
          id?: string
          is_preorder?: boolean
          order_id: string
          product_id?: string | null
          product_name: string
          product_sku: string
          quantity: number
          subtotal: number
          unit_price: number
          variant_label?: string | null
        }
        Update: {
          id?: string
          is_preorder?: boolean
          order_id?: string
          product_id?: string | null
          product_name?: string
          product_sku?: string
          quantity?: number
          subtotal?: number
          unit_price?: number
          variant_label?: string | null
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
        ]
      }
      orders: {
        Row: {
          cashier_id: string | null
          channel: string
          created_at: string
          expires_at: string | null
          id: string
          idempotency_key: string | null
          order_code: string
          paid_at: string | null
          payment_method: string
          pickup_note: string | null
          points_earned: number
          status: string
          subtotal: number
          total_amount: number
          updated_at: string
          user_id: string | null
        }
        Insert: {
          cashier_id?: string | null
          channel: string
          created_at?: string
          expires_at?: string | null
          id?: string
          idempotency_key?: string | null
          order_code: string
          paid_at?: string | null
          payment_method: string
          pickup_note?: string | null
          points_earned?: number
          status: string
          subtotal?: number
          total_amount?: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          cashier_id?: string | null
          channel?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          idempotency_key?: string | null
          order_code?: string
          paid_at?: string | null
          payment_method?: string
          pickup_note?: string | null
          points_earned?: number
          status?: string
          subtotal?: number
          total_amount?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_cashier_id_fkey"
            columns: ["cashier_id"]
            isOneToOne: false
            referencedRelation: "profiles"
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
      payments: {
        Row: {
          created_at: string
          gateway_ref: string
          id: string
          order_id: string
          paid_at: string | null
          payment_method: string
          status: string
        }
        Insert: {
          created_at?: string
          gateway_ref: string
          id?: string
          order_id: string
          paid_at?: string | null
          payment_method: string
          status?: string
        }
        Update: {
          created_at?: string
          gateway_ref?: string
          id?: string
          order_id?: string
          paid_at?: string | null
          payment_method?: string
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
      point_ledger: {
        Row: {
          created_at: string
          description: string
          id: string
          order_id: string | null
          points: number
          user_id: string
        }
        Insert: {
          created_at?: string
          description: string
          id?: string
          order_id?: string | null
          points: number
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          order_id?: string | null
          points?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "point_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "point_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          category: string
          created_at: string
          description: string
          id: string
          image_url: string | null
          is_active: boolean
          is_preorder: boolean
          min_stock: number
          name: string
          preorder_estimate: string | null
          price: number
          sku: string
          slug: string
          stock: number
          updated_at: string
        }
        Insert: {
          category: string
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_preorder?: boolean
          min_stock?: number
          name: string
          preorder_estimate?: string | null
          price: number
          sku: string
          slug: string
          stock?: number
          updated_at?: string
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_preorder?: boolean
          min_stock?: number
          name?: string
          preorder_estimate?: string | null
          price?: number
          sku?: string
          slug?: string
          stock?: number
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          member_code: string
          nim: string | null
          points_balance: number
          role: string
        }
        Insert: {
          created_at?: string
          full_name: string
          id: string
          is_active?: boolean
          member_code: string
          nim?: string | null
          points_balance?: number
          role?: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          is_active?: boolean
          member_code?: string
          nim?: string | null
          points_balance?: number
          role?: string
        }
        Relationships: []
      }
      shu_distributions: {
        Row: {
          created_at: string
          fiscal_year: number
          id: string
          member_total_transactions: number
          period_id: string
          share_ratio: number
          shu_amount: number
          user_id: string
        }
        Insert: {
          created_at?: string
          fiscal_year: number
          id?: string
          member_total_transactions?: number
          period_id: string
          share_ratio?: number
          shu_amount?: number
          user_id: string
        }
        Update: {
          created_at?: string
          fiscal_year?: number
          id?: string
          member_total_transactions?: number
          period_id?: string
          share_ratio?: number
          shu_amount?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shu_distributions_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "shu_periods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shu_distributions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      shu_periods: {
        Row: {
          created_by: string | null
          distributed_at: string
          fiscal_year: number
          id: string
          total_member_transactions: number
          total_pool: number
        }
        Insert: {
          created_by?: string | null
          distributed_at?: string
          fiscal_year: number
          id?: string
          total_member_transactions?: number
          total_pool: number
        }
        Update: {
          created_by?: string | null
          distributed_at?: string
          fiscal_year?: number
          id?: string
          total_member_transactions?: number
          total_pool?: number
        }
        Relationships: [
          {
            foreignKeyName: "shu_periods_created_by_fkey"
            columns: ["created_by"]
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
      admin_adjust_member_points: {
        Args: { p_delta: number; p_reason?: string; p_user_id: string }
        Returns: Json
      }
      admin_adjust_stock: {
        Args: {
          p_expected_stock?: number
          p_new_min_stock: number
          p_new_stock: number
          p_note?: string
          p_product_id: string
        }
        Returns: Json
      }
      advance_order_status: {
        Args: { p_new_status: string; p_order_id: string }
        Returns: Json
      }
      calculate_and_distribute_shu: {
        Args: { p_fiscal_year: number; p_total_pool: number }
        Returns: Json
      }
      confirm_order_payment: { Args: { p_order_id: string }; Returns: Json }
      create_online_order:
        | {
            Args: {
              p_items: Json
              p_payment_method: string
              p_pickup_note?: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_idempotency_key: string
              p_items: Json
              p_payment_method: string
              p_pickup_note: string
            }
            Returns: Json
          }
      create_pos_order:
        | {
            Args: {
              p_items: Json
              p_member_lookup?: string
              p_payment_method: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_idempotency_key: string
              p_items: Json
              p_member_lookup: string
              p_payment_method: string
            }
            Returns: Json
          }
      current_user_role: { Args: never; Returns: string }
      expire_unpaid_orders: { Args: never; Returns: number }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
