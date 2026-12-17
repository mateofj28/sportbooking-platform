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
      advertisements: {
        Row: {
          alt_text: string
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          image_mobile_url: string | null
          image_url: string
          is_active: boolean
          link_url: string | null
          localities: string[]
          priority: number
          scope: string
          starts_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alt_text: string
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          image_mobile_url?: string | null
          image_url: string
          is_active?: boolean
          link_url?: string | null
          localities?: string[]
          priority?: number
          scope?: string
          starts_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          alt_text?: string
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          image_mobile_url?: string | null
          image_url?: string
          is_active?: boolean
          link_url?: string | null
          localities?: string[]
          priority?: number
          scope?: string
          starts_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "advertisements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "advertisements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      ar_localities: {
        Row: {
          category: string
          code: string
          kind: string
          name: string
          province_code: string
        }
        ComputedFields: never
        Insert: {
          category: string
          code: string
          kind: string
          name: string
          province_code: string
        }
        Update: {
          category?: string
          code?: string
          kind?: string
          name?: string
          province_code?: string
        }
        Relationships: []
      }
      blocked_slots: {
        Row: {
          created_at: string
          created_by: string
          end_datetime: string
          facility_id: string
          id: string
          reason: string | null
          start_datetime: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          end_datetime: string
          facility_id: string
          id?: string
          reason?: string | null
          start_datetime: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          end_datetime?: string
          facility_id?: string
          id?: string
          reason?: string | null
          start_datetime?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocked_slots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocked_slots_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocked_slots_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_price_changes: {
        Row: {
          booking_id: string
          changed_at: string
          currency: string
          new_total: number
          notified_at: string | null
          old_total: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          changed_at?: string
          currency?: string
          new_total: number
          notified_at?: string | null
          old_total: number
          user_id: string
        }
        Update: {
          booking_id?: string
          changed_at?: string
          currency?: string
          new_total?: number
          notified_at?: string | null
          old_total?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_price_changes_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_price_changes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_price_changes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          base_price: number
          cancellation_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          commission_amount: number
          created_at: string
          created_by: string
          currency: string
          end_datetime: string
          facility_id: string
          id: string
          notes: string | null
          paid_at: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          recurring_booking_id: string | null
          reminder_sent_at: string | null
          start_datetime: string
          status: Database["public"]["Enums"]["booking_status"]
          total_price: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          base_price?: number
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          commission_amount?: number
          created_at?: string
          created_by: string
          currency?: string
          end_datetime: string
          facility_id: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          recurring_booking_id?: string | null
          reminder_sent_at?: string | null
          start_datetime: string
          status?: Database["public"]["Enums"]["booking_status"]
          total_price: number
          updated_at?: string
          user_id: string
        }
        Update: {
          base_price?: number
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          commission_amount?: number
          created_at?: string
          created_by?: string
          currency?: string
          end_datetime?: string
          facility_id?: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          recurring_booking_id?: string | null
          reminder_sent_at?: string | null
          start_datetime?: string
          status?: Database["public"]["Enums"]["booking_status"]
          total_price?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_recurring_booking_id_fkey"
            columns: ["recurring_booking_id"]
            isOneToOne: false
            referencedRelation: "recurring_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      business_totals_audit: {
        Row: {
          checked_at: string
          drift: NonNullable<Json>
          id: number
        }
        ComputedFields: never
        Insert: {
          checked_at?: string
          drift: NonNullable<Json>
          id?: never
        }
        Update: {
          checked_at?: string
          drift?: NonNullable<Json>
          id?: never
        }
        Relationships: []
      }
      business_totals_shards: {
        Row: {
          collected: number
          commission: number
          in_wallets: number
          paid_to_schools: number
          paid_to_trainers: number
          paid_to_venues: number
          pending_to_schools: number
          pending_to_trainers: number
          pending_to_venues: number
          played: number
          slot: number
          spent_net: number
        }
        ComputedFields: never
        Insert: {
          collected?: number
          commission?: number
          in_wallets?: number
          paid_to_schools?: number
          paid_to_trainers?: number
          paid_to_venues?: number
          pending_to_schools?: number
          pending_to_trainers?: number
          pending_to_venues?: number
          played?: number
          slot: number
          spent_net?: number
        }
        Update: {
          collected?: number
          commission?: number
          in_wallets?: number
          paid_to_schools?: number
          paid_to_trainers?: number
          paid_to_venues?: number
          pending_to_schools?: number
          pending_to_trainers?: number
          pending_to_venues?: number
          played?: number
          slot?: number
          spent_net?: number
        }
        Relationships: []
      }
      class_booking_changes: {
        Row: {
          cancelled: boolean
          changed_at: string
          class_booking_id: string
          new_location: string
          new_start: string
          new_total: number
          notified_at: string | null
          old_location: string
          old_start: string
          old_total: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancelled?: boolean
          changed_at?: string
          class_booking_id: string
          new_location: string
          new_start: string
          new_total: number
          notified_at?: string | null
          old_location: string
          old_start: string
          old_total: number
          user_id: string
        }
        Update: {
          cancelled?: boolean
          changed_at?: string
          class_booking_id?: string
          new_location?: string
          new_start?: string
          new_total?: number
          notified_at?: string | null
          old_location?: string
          old_start?: string
          old_total?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_booking_changes_class_booking_id_fkey"
            columns: ["class_booking_id"]
            isOneToOne: true
            referencedRelation: "class_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_booking_changes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_booking_changes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      class_bookings: {
        Row: {
          base_price: number
          cancellation_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          cancelled_by_role: string | null
          class_id: string
          commission_amount: number
          created_at: string
          created_by: string | null
          id: string
          paid_at: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          recurring_class_id: string | null
          reminder_sent_at: string | null
          status: Database["public"]["Enums"]["booking_status"]
          total_price: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          base_price: number
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_by_role?: string | null
          class_id: string
          commission_amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          paid_at?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          recurring_class_id?: string | null
          reminder_sent_at?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          total_price: number
          updated_at?: string
          user_id: string
        }
        Update: {
          base_price?: number
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_by_role?: string | null
          class_id?: string
          commission_amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          paid_at?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          recurring_class_id?: string | null
          reminder_sent_at?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          total_price?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_bookings_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_bookings_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_bookings_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "trainer_classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_bookings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_bookings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_bookings_recurring_class_id_fkey"
            columns: ["recurring_class_id"]
            isOneToOne: false
            referencedRelation: "recurring_classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_bookings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_bookings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      facilities: {
        Row: {
          capacity: number | null
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          is_indoor: boolean
          max_booking_duration: number
          min_booking_duration: number
          name: string
          sport_id: string
          surface_type: string | null
          updated_at: string
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          capacity?: number | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_indoor?: boolean
          max_booking_duration: number
          min_booking_duration: number
          name: string
          sport_id: string
          surface_type?: string | null
          updated_at?: string
          venue_id: string
        }
        Update: {
          capacity?: number | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_indoor?: boolean
          max_booking_duration?: number
          min_booking_duration?: number
          name?: string
          sport_id?: string
          surface_type?: string | null
          updated_at?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "facilities_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facilities_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_reads: {
        Row: {
          id: string
          notification_id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          notification_id: string
          read_at?: string
          user_id: string
        }
        Update: {
          id?: string
          notification_id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_reads_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: false
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          admin_only: boolean
          body: string
          booking_id: string | null
          created_at: string
          data: Json | null
          id: string
          school_id: string | null
          school_only: boolean
          title: string
          trainer_id: string | null
          trainer_only: boolean
          type: Database["public"]["Enums"]["notification_type"]
          venue_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_only?: boolean
          body: string
          booking_id?: string | null
          created_at?: string
          data?: Json | null
          id?: string
          school_id?: string | null
          school_only?: boolean
          title: string
          trainer_id?: string | null
          trainer_only?: boolean
          type: Database["public"]["Enums"]["notification_type"]
          venue_id?: string | null
        }
        Update: {
          admin_only?: boolean
          body?: string
          booking_id?: string | null
          created_at?: string
          data?: Json | null
          id?: string
          school_id?: string | null
          school_only?: boolean
          title?: string
          trainer_id?: string | null
          trainer_only?: boolean
          type?: Database["public"]["Enums"]["notification_type"]
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      pricing: {
        Row: {
          created_at: string
          currency: string
          day_of_week: number | null
          end_time: string
          facility_id: string
          id: string
          is_active: boolean
          price_per_hour: number
          profit_percent: number
          start_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          day_of_week?: number | null
          end_time: string
          facility_id: string
          id?: string
          is_active?: boolean
          price_per_hour: number
          profit_percent?: number
          start_time: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          day_of_week?: number | null
          end_time?: string
          facility_id?: string
          id?: string
          is_active?: boolean
          price_per_hour?: number
          profit_percent?: number
          start_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pricing_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          dni: string | null
          email: string | null
          first_name: string
          id: string
          is_active: boolean
          last_name: string
          phone: string | null
          province: string | null
          role: Database["public"]["Enums"]["role"]
          updated_at: string
          venue_id: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          dni?: string | null
          email?: string | null
          first_name?: string
          id: string
          is_active?: boolean
          last_name?: string
          phone?: string | null
          province?: string | null
          role?: Database["public"]["Enums"]["role"]
          updated_at?: string
          venue_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          dni?: string | null
          email?: string | null
          first_name?: string
          id?: string
          is_active?: boolean
          last_name?: string
          phone?: string | null
          province?: string | null
          role?: Database["public"]["Enums"]["role"]
          updated_at?: string
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_bookings: {
        Row: {
          created_at: string
          created_by: string
          day_of_week: number
          end_date: string
          end_time: string
          facility_id: string
          id: string
          is_active: boolean
          start_date: string
          start_time: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          day_of_week: number
          end_date: string
          end_time: string
          facility_id: string
          id?: string
          is_active?: boolean
          start_date: string
          start_time: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          day_of_week?: number
          end_date?: string
          end_time?: string
          facility_id?: string
          id?: string
          is_active?: boolean
          start_date?: string
          start_time?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_bookings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_bookings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_bookings_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_bookings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_bookings_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_classes: {
        Row: {
          created_at: string
          created_by: string | null
          day_of_week: number
          end_date: string
          id: string
          is_active: boolean
          minutes: number
          slot_id: string | null
          sport_id: string
          start_date: string
          start_time: string
          trainer_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          day_of_week: number
          end_date: string
          id?: string
          is_active?: boolean
          minutes: number
          slot_id?: string | null
          sport_id: string
          start_date: string
          start_time: string
          trainer_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          day_of_week?: number
          end_date?: string
          id?: string
          is_active?: boolean
          minutes?: number
          slot_id?: string | null
          sport_id?: string
          start_date?: string
          start_time?: string
          trainer_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_classes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_classes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_classes_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "trainer_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_classes_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_classes_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "trainers"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "recurring_classes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_classes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      schedules: {
        Row: {
          close_time: string
          created_at: string
          day_of_week: number
          facility_id: string
          id: string
          is_active: boolean
          open_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          close_time: string
          created_at?: string
          day_of_week: number
          facility_id: string
          id?: string
          is_active?: boolean
          open_time: string
          updated_at?: string
        }
        Update: {
          close_time?: string
          created_at?: string
          day_of_week?: number
          facility_id?: string
          id?: string
          is_active?: boolean
          open_time?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "schedules_facility_id_fkey"
            columns: ["facility_id"]
            isOneToOne: false
            referencedRelation: "facilities"
            referencedColumns: ["id"]
          },
        ]
      }
      school_applications_seen: {
        Row: {
          school_id: string
          seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          school_id: string
          seen_at?: string
          user_id: string
        }
        Update: {
          school_id?: string
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_applications_seen_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_applications_seen_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_applications_seen_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      school_attendance: {
        Row: {
          class_id: string
          enrollment_id: string
          marked_at: string
          marked_by: string | null
          status: Database["public"]["Enums"]["school_attendance_status"]
        }
        ComputedFields: never
        Insert: {
          class_id: string
          enrollment_id: string
          marked_at?: string
          marked_by?: string | null
          status: Database["public"]["Enums"]["school_attendance_status"]
        }
        Update: {
          class_id?: string
          enrollment_id?: string
          marked_at?: string
          marked_by?: string | null
          status?: Database["public"]["Enums"]["school_attendance_status"]
        }
        Relationships: [
          {
            foreignKeyName: "school_attendance_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "school_classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_attendance_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "school_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_attendance_marked_by_fkey"
            columns: ["marked_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_attendance_marked_by_fkey"
            columns: ["marked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      school_classes: {
        Row: {
          activity: string | null
          activity_at: string | null
          activity_by: string | null
          activity_shared: boolean
          class_date: string
          created_at: string
          created_by: string | null
          division_id: string
          end_time: string
          id: string
          schedule_id: string | null
          start_time: string
          status: Database["public"]["Enums"]["school_class_status"]
          suspend_reason: string | null
        }
        ComputedFields: never
        Insert: {
          activity?: string | null
          activity_at?: string | null
          activity_by?: string | null
          activity_shared?: boolean
          class_date: string
          created_at?: string
          created_by?: string | null
          division_id: string
          end_time: string
          id?: string
          schedule_id?: string | null
          start_time: string
          status?: Database["public"]["Enums"]["school_class_status"]
          suspend_reason?: string | null
        }
        Update: {
          activity?: string | null
          activity_at?: string | null
          activity_by?: string | null
          activity_shared?: boolean
          class_date?: string
          created_at?: string
          created_by?: string | null
          division_id?: string
          end_time?: string
          id?: string
          schedule_id?: string | null
          start_time?: string
          status?: Database["public"]["Enums"]["school_class_status"]
          suspend_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "school_classes_activity_by_fkey"
            columns: ["activity_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_classes_activity_by_fkey"
            columns: ["activity_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_classes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_classes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_classes_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "school_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_classes_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "school_division_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      school_division_schedules: {
        Row: {
          day_of_week: number
          division_id: string
          end_time: string
          id: string
          start_time: string
        }
        ComputedFields: never
        Insert: {
          day_of_week: number
          division_id: string
          end_time: string
          id?: string
          start_time: string
        }
        Update: {
          day_of_week?: number
          division_id?: string
          end_time?: string
          id?: string
          start_time?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_division_schedules_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "school_divisions"
            referencedColumns: ["id"]
          },
        ]
      }
      school_division_teachers: {
        Row: {
          division_id: string
          teacher_id: string
        }
        ComputedFields: never
        Insert: {
          division_id: string
          teacher_id: string
        }
        Update: {
          division_id?: string
          teacher_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_division_teachers_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "school_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_division_teachers_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "school_teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      school_divisions: {
        Row: {
          age_from: number | null
          age_to: number | null
          capacity: number
          created_at: string
          id: string
          is_active: boolean
          location: string
          monthly_fee: number
          name: string
          school_id: string
          updated_at: string
          venue_id: string | null
          whatsapp_group_url: string | null
        }
        ComputedFields: never
        Insert: {
          age_from?: number | null
          age_to?: number | null
          capacity: number
          created_at?: string
          id?: string
          is_active?: boolean
          location: string
          monthly_fee: number
          name: string
          school_id: string
          updated_at?: string
          venue_id?: string | null
          whatsapp_group_url?: string | null
        }
        Update: {
          age_from?: number | null
          age_to?: number | null
          capacity?: number
          created_at?: string
          id?: string
          is_active?: boolean
          location?: string
          monthly_fee?: number
          name?: string
          school_id?: string
          updated_at?: string
          venue_id?: string | null
          whatsapp_group_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "school_divisions_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_divisions_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      school_email_queue: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          id: string
          kind: string
          sent_at: string | null
          to_user: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          kind: string
          sent_at?: string | null
          to_user: string
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          kind?: string
          sent_at?: string | null
          to_user?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_email_queue_to_user_fkey"
            columns: ["to_user"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_email_queue_to_user_fkey"
            columns: ["to_user"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      school_enrollment_stints: {
        Row: {
          division_id: string
          ends_on: string | null
          enrollment_id: string
          id: string
          starts_on: string
        }
        ComputedFields: never
        Insert: {
          division_id: string
          ends_on?: string | null
          enrollment_id: string
          id?: string
          starts_on: string
        }
        Update: {
          division_id?: string
          ends_on?: string | null
          enrollment_id?: string
          id?: string
          starts_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_enrollment_stints_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "school_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_enrollment_stints_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "school_enrollments"
            referencedColumns: ["id"]
          },
        ]
      }
      school_enrollments: {
        Row: {
          answers: NonNullable<Json>
          auto_pay: boolean
          created_by: string | null
          decided_at: string | null
          decided_by: string | null
          division_id: string | null
          ended_at: string | null
          ended_by: string | null
          hold_amount: number
          id: string
          reject_reason: string | null
          requested_at: string
          requested_division_id: string | null
          school_id: string
          status: Database["public"]["Enums"]["school_enrollment_status"]
          student_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          auto_pay?: boolean
          created_by?: string | null
          decided_at?: string | null
          decided_by?: string | null
          division_id?: string | null
          ended_at?: string | null
          ended_by?: string | null
          hold_amount?: number
          id?: string
          reject_reason?: string | null
          requested_at?: string
          requested_division_id?: string | null
          school_id: string
          status: Database["public"]["Enums"]["school_enrollment_status"]
          student_id: string
        }
        Update: {
          answers?: NonNullable<Json>
          auto_pay?: boolean
          created_by?: string | null
          decided_at?: string | null
          decided_by?: string | null
          division_id?: string | null
          ended_at?: string | null
          ended_by?: string | null
          hold_amount?: number
          id?: string
          reject_reason?: string | null
          requested_at?: string
          requested_division_id?: string | null
          school_id?: string
          status?: Database["public"]["Enums"]["school_enrollment_status"]
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_enrollments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_enrollments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_enrollments_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_enrollments_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_enrollments_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "school_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_enrollments_ended_by_fkey"
            columns: ["ended_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_enrollments_ended_by_fkey"
            columns: ["ended_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_enrollments_requested_division_id_fkey"
            columns: ["requested_division_id"]
            isOneToOne: false
            referencedRelation: "school_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_enrollments_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_enrollments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      school_feed_seen: {
        Row: {
          seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          seen_at?: string
          user_id: string
        }
        Update: {
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_feed_seen_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_feed_seen_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      school_fees: {
        Row: {
          base_amount: number
          commission_amount: number
          created_at: string
          division_id: string | null
          due_date: string
          enrollment_id: string
          id: string
          is_first: boolean
          overdue_notified_at: string | null
          paid_at: string | null
          period: string
          reminded_at: string | null
          school_id: string
          status: Database["public"]["Enums"]["school_fee_status"]
          total_amount: number
        }
        ComputedFields: never
        Insert: {
          base_amount: number
          commission_amount: number
          created_at?: string
          division_id?: string | null
          due_date: string
          enrollment_id: string
          id?: string
          is_first?: boolean
          overdue_notified_at?: string | null
          paid_at?: string | null
          period: string
          reminded_at?: string | null
          school_id: string
          status?: Database["public"]["Enums"]["school_fee_status"]
          total_amount: number
        }
        Update: {
          base_amount?: number
          commission_amount?: number
          created_at?: string
          division_id?: string | null
          due_date?: string
          enrollment_id?: string
          id?: string
          is_first?: boolean
          overdue_notified_at?: string | null
          paid_at?: string | null
          period?: string
          reminded_at?: string | null
          school_id?: string
          status?: Database["public"]["Enums"]["school_fee_status"]
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "school_fees_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "school_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_fees_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "school_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_fees_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_invitations: {
        Row: {
          answered_at: string | null
          created_at: string
          dni: string
          email: string | null
          email_sent_at: string | null
          id: string
          invited_by: string | null
          kind: Database["public"]["Enums"]["school_member_kind"]
          school_id: string
          status: Database["public"]["Enums"]["school_invitation_status"]
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          answered_at?: string | null
          created_at?: string
          dni: string
          email?: string | null
          email_sent_at?: string | null
          id?: string
          invited_by?: string | null
          kind: Database["public"]["Enums"]["school_member_kind"]
          school_id: string
          status?: Database["public"]["Enums"]["school_invitation_status"]
          user_id?: string | null
        }
        Update: {
          answered_at?: string | null
          created_at?: string
          dni?: string
          email?: string | null
          email_sent_at?: string | null
          id?: string
          invited_by?: string | null
          kind?: Database["public"]["Enums"]["school_member_kind"]
          school_id?: string
          status?: Database["public"]["Enums"]["school_invitation_status"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "school_invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_invitations_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_invitations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_invitations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      school_ledger: {
        Row: {
          amount: number
          commission: number
          created_at: string
          detail: string
          id: string
          kind: Database["public"]["Enums"]["school_ledger_kind"]
          school_fee_id: string | null
          school_id: string
          settlement_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          commission?: number
          created_at?: string
          detail: string
          id?: string
          kind: Database["public"]["Enums"]["school_ledger_kind"]
          school_fee_id?: string | null
          school_id: string
          settlement_id?: string | null
        }
        Update: {
          amount?: number
          commission?: number
          created_at?: string
          detail?: string
          id?: string
          kind?: Database["public"]["Enums"]["school_ledger_kind"]
          school_fee_id?: string | null
          school_id?: string
          settlement_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "school_ledger_school_fee_id_fkey"
            columns: ["school_fee_id"]
            isOneToOne: false
            referencedRelation: "school_fees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_ledger_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_ledger_settlement_fk"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "school_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      school_members: {
        Row: {
          added_by: string | null
          created_at: string
          kind: Database["public"]["Enums"]["school_member_kind"]
          school_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          kind: Database["public"]["Enums"]["school_member_kind"]
          school_id: string
          user_id: string
        }
        Update: {
          added_by?: string | null
          created_at?: string
          kind?: Database["public"]["Enums"]["school_member_kind"]
          school_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_members_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_members_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_members_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      school_members_seen: {
        Row: {
          school_id: string
          seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          school_id: string
          seen_at?: string
          user_id: string
        }
        Update: {
          school_id?: string
          seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_members_seen_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_members_seen_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_members_seen_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      school_observations: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          edited_at: string | null
          enrollment_id: string
          id: string
          school_id: string
          shared: boolean
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          edited_at?: string | null
          enrollment_id: string
          id?: string
          school_id: string
          shared?: boolean
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          edited_at?: string | null
          enrollment_id?: string
          id?: string
          school_id?: string
          shared?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "school_observations_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_observations_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_observations_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "school_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_observations_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_payout_requests: {
        Row: {
          amount: number
          id: string
          reject_reason: string | null
          requested_at: string
          requested_by: string | null
          resolved_at: string | null
          resolved_by: string | null
          school_id: string
          settlement_id: string | null
          status: Database["public"]["Enums"]["payout_request_status"]
        }
        ComputedFields: never
        Insert: {
          amount: number
          id?: string
          reject_reason?: string | null
          requested_at?: string
          requested_by?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          school_id: string
          settlement_id?: string | null
          status?: Database["public"]["Enums"]["payout_request_status"]
        }
        Update: {
          amount?: number
          id?: string
          reject_reason?: string | null
          requested_at?: string
          requested_by?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          school_id?: string
          settlement_id?: string | null
          status?: Database["public"]["Enums"]["payout_request_status"]
        }
        Relationships: [
          {
            foreignKeyName: "school_payout_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_payout_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_payout_requests_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_payout_requests_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_payout_requests_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_payout_requests_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "school_settlements"
            referencedColumns: ["id"]
          },
        ]
      }
      school_questions: {
        Row: {
          id: string
          position: number
          required: boolean
          school_id: string
          text: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          position: number
          required?: boolean
          school_id: string
          text: string
        }
        Update: {
          id?: string
          position?: number
          required?: boolean
          school_id?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_questions_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_settlements: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          receipt_path: string | null
          school_id: string
          transfer_ref: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          receipt_path?: string | null
          school_id: string
          transfer_ref?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          receipt_path?: string | null
          school_id?: string
          transfer_ref?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "school_settlements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_settlements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_settlements_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      school_teachers: {
        Row: {
          created_at: string
          first_name: string
          id: string
          last_name: string
          member_user_id: string | null
          phone: string | null
          photo_url: string | null
          school_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          first_name: string
          id?: string
          last_name: string
          member_user_id?: string | null
          phone?: string | null
          photo_url?: string | null
          school_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          first_name?: string
          id?: string
          last_name?: string
          member_user_id?: string | null
          phone?: string | null
          photo_url?: string | null
          school_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "school_teachers_member_user_id_fkey"
            columns: ["member_user_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_teachers_member_user_id_fkey"
            columns: ["member_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "school_teachers_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      schools: {
        Row: {
          commission_percent: number
          created_at: string
          created_by: string | null
          description: string | null
          first_fee_mode: Database["public"]["Enums"]["school_first_fee_mode"]
          id: string
          logo_url: string | null
          name: string
          phone: string | null
          published_at: string | null
          sport_id: string
          status: Database["public"]["Enums"]["school_status"]
          suspended_at: string | null
          suspended_reason: string | null
          updated_at: string
          whatsapp_group_url: string | null
        }
        ComputedFields: never
        Insert: {
          commission_percent?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          first_fee_mode?: Database["public"]["Enums"]["school_first_fee_mode"]
          id?: string
          logo_url?: string | null
          name: string
          phone?: string | null
          published_at?: string | null
          sport_id: string
          status?: Database["public"]["Enums"]["school_status"]
          suspended_at?: string | null
          suspended_reason?: string | null
          updated_at?: string
          whatsapp_group_url?: string | null
        }
        Update: {
          commission_percent?: number
          created_at?: string
          created_by?: string | null
          description?: string | null
          first_fee_mode?: Database["public"]["Enums"]["school_first_fee_mode"]
          id?: string
          logo_url?: string | null
          name?: string
          phone?: string | null
          published_at?: string | null
          sport_id?: string
          status?: Database["public"]["Enums"]["school_status"]
          suspended_at?: string | null
          suspended_reason?: string | null
          updated_at?: string
          whatsapp_group_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "schools_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schools_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "schools_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      sport_categories: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          position: number
          sport_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          position?: number
          sport_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          position?: number
          sport_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sport_categories_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      sports: {
        Row: {
          billing_type: Database["public"]["Enums"]["billing_type"]
          classes_enabled: boolean
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          max_players: number | null
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_type?: Database["public"]["Enums"]["billing_type"]
          classes_enabled?: boolean
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          max_players?: number | null
          name: string
          updated_at?: string
        }
        Update: {
          billing_type?: Database["public"]["Enums"]["billing_type"]
          classes_enabled?: boolean
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          max_players?: number | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      students: {
        Row: {
          birth_date: string
          created_at: string
          dni: string
          emergency_name: string
          emergency_phone: string
          first_name: string
          guardian_id: string
          id: string
          last_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birth_date: string
          created_at?: string
          dni: string
          emergency_name: string
          emergency_phone: string
          first_name: string
          guardian_id: string
          id?: string
          last_name: string
          updated_at?: string
        }
        Update: {
          birth_date?: string
          created_at?: string
          dni?: string
          emergency_name?: string
          emergency_phone?: string
          first_name?: string
          guardian_id?: string
          id?: string
          last_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "students_guardian_id_fkey"
            columns: ["guardian_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_guardian_id_fkey"
            columns: ["guardian_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trainer_blocks: {
        Row: {
          created_at: string
          end_date: string
          id: string
          reason: string | null
          start_date: string
          trainer_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date: string
          id?: string
          reason?: string | null
          start_date: string
          trainer_id: string
        }
        Update: {
          created_at?: string
          end_date?: string
          id?: string
          reason?: string | null
          start_date?: string
          trainer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trainer_blocks_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "trainers"
            referencedColumns: ["user_id"]
          },
        ]
      }
      trainer_class_categories: {
        Row: {
          category_id: string
          class_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          class_id: string
        }
        Update: {
          category_id?: string
          class_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trainer_class_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "sport_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_class_categories_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "trainer_classes"
            referencedColumns: ["id"]
          },
        ]
      }
      trainer_classes: {
        Row: {
          cancellation_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          capacity: number
          created_at: string
          end_datetime: string
          id: string
          is_group: boolean
          location: string
          minutes: number
          reminder_sent_at: string | null
          slot_id: string | null
          sport_id: string
          start_datetime: string
          status: Database["public"]["Enums"]["class_status"]
          trainer_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          capacity: number
          created_at?: string
          end_datetime: string
          id?: string
          is_group: boolean
          location: string
          minutes: number
          reminder_sent_at?: string | null
          slot_id?: string | null
          sport_id: string
          start_datetime: string
          status?: Database["public"]["Enums"]["class_status"]
          trainer_id: string
          updated_at?: string
        }
        Update: {
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          capacity?: number
          created_at?: string
          end_datetime?: string
          id?: string
          is_group?: boolean
          location?: string
          minutes?: number
          reminder_sent_at?: string | null
          slot_id?: string | null
          sport_id?: string
          start_datetime?: string
          status?: Database["public"]["Enums"]["class_status"]
          trainer_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "trainer_classes_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_classes_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_classes_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "trainer_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_classes_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_classes_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "trainers"
            referencedColumns: ["user_id"]
          },
        ]
      }
      trainer_ledger: {
        Row: {
          amount: number
          class_booking_id: string | null
          commission: number
          created_at: string
          detail: string
          id: string
          kind: Database["public"]["Enums"]["trainer_ledger_kind"]
          settlement_id: string | null
          trainer_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          class_booking_id?: string | null
          commission?: number
          created_at?: string
          detail: string
          id?: string
          kind: Database["public"]["Enums"]["trainer_ledger_kind"]
          settlement_id?: string | null
          trainer_id: string
        }
        Update: {
          amount?: number
          class_booking_id?: string | null
          commission?: number
          created_at?: string
          detail?: string
          id?: string
          kind?: Database["public"]["Enums"]["trainer_ledger_kind"]
          settlement_id?: string | null
          trainer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trainer_ledger_class_booking_id_fkey"
            columns: ["class_booking_id"]
            isOneToOne: false
            referencedRelation: "class_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_ledger_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "trainer_settlements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_ledger_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "trainers"
            referencedColumns: ["user_id"]
          },
        ]
      }
      trainer_payout_requests: {
        Row: {
          amount: number
          id: string
          reject_reason: string | null
          requested_at: string
          resolved_at: string | null
          resolved_by: string | null
          settlement_id: string | null
          status: Database["public"]["Enums"]["payout_request_status"]
          trainer_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          id?: string
          reject_reason?: string | null
          requested_at?: string
          resolved_at?: string | null
          resolved_by?: string | null
          settlement_id?: string | null
          status?: Database["public"]["Enums"]["payout_request_status"]
          trainer_id: string
        }
        Update: {
          amount?: number
          id?: string
          reject_reason?: string | null
          requested_at?: string
          resolved_at?: string | null
          resolved_by?: string | null
          settlement_id?: string | null
          status?: Database["public"]["Enums"]["payout_request_status"]
          trainer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trainer_payout_requests_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_payout_requests_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_payout_requests_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "trainer_settlements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_payout_requests_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "trainers"
            referencedColumns: ["user_id"]
          },
        ]
      }
      trainer_settlements: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          receipt_path: string | null
          trainer_id: string
          transfer_ref: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          receipt_path?: string | null
          trainer_id: string
          transfer_ref?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          receipt_path?: string | null
          trainer_id?: string
          transfer_ref?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trainer_settlements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_settlements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_settlements_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "trainers"
            referencedColumns: ["user_id"]
          },
        ]
      }
      trainer_slot_categories: {
        Row: {
          category_id: string
          slot_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          slot_id: string
        }
        Update: {
          category_id?: string
          slot_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trainer_slot_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "sport_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_slot_categories_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "trainer_slots"
            referencedColumns: ["id"]
          },
        ]
      }
      trainer_slot_sports: {
        Row: {
          slot_id: string
          sport_id: string
        }
        ComputedFields: never
        Insert: {
          slot_id: string
          sport_id: string
        }
        Update: {
          slot_id?: string
          sport_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trainer_slot_sports_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "trainer_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_slot_sports_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
        ]
      }
      trainer_slots: {
        Row: {
          audience: string
          commission_percent: number
          created_at: string
          day_of_week: number
          duration_minutes: number[]
          end_time: string
          id: string
          is_active: boolean
          locality_code: string | null
          location: string
          max_students: number
          rate_group: number | null
          rate_individual: number
          start_time: string
          trainer_id: string
          updated_at: string
          venue_id: string | null
        }
        ComputedFields: never
        Insert: {
          audience?: string
          commission_percent?: number
          created_at?: string
          day_of_week: number
          duration_minutes?: number[]
          end_time: string
          id?: string
          is_active?: boolean
          locality_code?: string | null
          location: string
          max_students?: number
          rate_group?: number | null
          rate_individual: number
          start_time: string
          trainer_id: string
          updated_at?: string
          venue_id?: string | null
        }
        Update: {
          audience?: string
          commission_percent?: number
          created_at?: string
          day_of_week?: number
          duration_minutes?: number[]
          end_time?: string
          id?: string
          is_active?: boolean
          locality_code?: string | null
          location?: string
          max_students?: number
          rate_group?: number | null
          rate_individual?: number
          start_time?: string
          trainer_id?: string
          updated_at?: string
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trainer_slots_locality_code_fkey"
            columns: ["locality_code"]
            isOneToOne: false
            referencedRelation: "ar_localities"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "trainer_slots_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "trainers"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "trainer_slots_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      trainer_sports: {
        Row: {
          sport_id: string
          trainer_id: string
        }
        ComputedFields: never
        Insert: {
          sport_id: string
          trainer_id: string
        }
        Update: {
          sport_id?: string
          trainer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trainer_sports_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_sports_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "trainers"
            referencedColumns: ["user_id"]
          },
        ]
      }
      trainer_student_notes: {
        Row: {
          body: string
          created_at: string
          edited_at: string | null
          id: string
          student_id: string
          trainer_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          edited_at?: string | null
          id?: string
          student_id: string
          trainer_id: string
        }
        Update: {
          body?: string
          created_at?: string
          edited_at?: string | null
          id?: string
          student_id?: string
          trainer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trainer_student_notes_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_student_notes_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainer_student_notes_trainer_id_fkey"
            columns: ["trainer_id"]
            isOneToOne: false
            referencedRelation: "trainers"
            referencedColumns: ["user_id"]
          },
        ]
      }
      trainers: {
        Row: {
          bio: string | null
          created_at: string
          created_by: string | null
          experience: string | null
          published_at: string | null
          status: Database["public"]["Enums"]["trainer_status"]
          suspended_at: string | null
          suspended_reason: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          created_at?: string
          created_by?: string | null
          experience?: string | null
          published_at?: string | null
          status?: Database["public"]["Enums"]["trainer_status"]
          suspended_at?: string | null
          suspended_reason?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          bio?: string | null
          created_at?: string
          created_by?: string | null
          experience?: string | null
          published_at?: string | null
          status?: Database["public"]["Enums"]["trainer_status"]
          suspended_at?: string | null
          suspended_reason?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trainers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trainers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_ledger: {
        Row: {
          amount: number
          booking_id: string | null
          commission: number
          created_at: string
          detail: string
          id: string
          kind: Database["public"]["Enums"]["venue_ledger_kind"]
          period: string
          settlement_id: string | null
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          booking_id?: string | null
          commission?: number
          created_at?: string
          detail: string
          id?: string
          kind: Database["public"]["Enums"]["venue_ledger_kind"]
          period: string
          settlement_id?: string | null
          venue_id: string
        }
        Update: {
          amount?: number
          booking_id?: string | null
          commission?: number
          created_at?: string
          detail?: string
          id?: string
          kind?: Database["public"]["Enums"]["venue_ledger_kind"]
          period?: string
          settlement_id?: string | null
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_ledger_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_ledger_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "venue_settlements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_ledger_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_payout_requests: {
        Row: {
          amount: number
          id: string
          reject_reason: string | null
          requested_at: string
          requested_by: string | null
          resolved_at: string | null
          resolved_by: string | null
          settlement_id: string | null
          status: Database["public"]["Enums"]["payout_request_status"]
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          id?: string
          reject_reason?: string | null
          requested_at?: string
          requested_by?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          settlement_id?: string | null
          status?: Database["public"]["Enums"]["payout_request_status"]
          venue_id: string
        }
        Update: {
          amount?: number
          id?: string
          reject_reason?: string | null
          requested_at?: string
          requested_by?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          settlement_id?: string | null
          status?: Database["public"]["Enums"]["payout_request_status"]
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_payout_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_payout_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_payout_requests_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_payout_requests_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_payout_requests_settlement_id_fkey"
            columns: ["settlement_id"]
            isOneToOne: false
            referencedRelation: "venue_settlements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_payout_requests_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_settlements: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          period: string
          receipt_path: string | null
          transfer_ref: string | null
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          period: string
          receipt_path?: string | null
          transfer_ref?: string | null
          venue_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          period?: string
          receipt_path?: string | null
          transfer_ref?: string | null
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_settlements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_settlements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_settlements_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_sports: {
        Row: {
          sport_id: string
          venue_id: string
        }
        ComputedFields: never
        Insert: {
          sport_id: string
          venue_id: string
        }
        Update: {
          sport_id?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_sports_sport_id_fkey"
            columns: ["sport_id"]
            isOneToOne: false
            referencedRelation: "sports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_sports_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venues: {
        Row: {
          address: string
          amenities: string[]
          city: string
          country: string
          created_at: string
          description: string | null
          email: string | null
          id: string
          image_url: string | null
          is_active: boolean
          latitude: number | null
          locality_code: string | null
          longitude: number | null
          name: string
          phone: string | null
          slug: string
          state: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address: string
          amenities?: string[]
          city: string
          country: string
          created_at?: string
          description?: string | null
          email?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          latitude?: number | null
          locality_code?: string | null
          longitude?: number | null
          name: string
          phone?: string | null
          slug: string
          state?: string | null
          updated_at?: string
        }
        Update: {
          address?: string
          amenities?: string[]
          city?: string
          country?: string
          created_at?: string
          description?: string | null
          email?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          latitude?: number | null
          locality_code?: string | null
          longitude?: number | null
          name?: string
          phone?: string | null
          slug?: string
          state?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "venues_locality_code_fkey"
            columns: ["locality_code"]
            isOneToOne: false
            referencedRelation: "ar_localities"
            referencedColumns: ["code"]
          },
        ]
      }
      wallet_transactions: {
        Row: {
          amount: number
          balance_after: number
          booking_id: string | null
          class_booking_id: string | null
          created_at: string
          created_by: string | null
          detail: string
          id: string
          kind: Database["public"]["Enums"]["wallet_tx_kind"]
          reason: string | null
          school_enrollment_id: string | null
          school_fee_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after: number
          booking_id?: string | null
          class_booking_id?: string | null
          created_at?: string
          created_by?: string | null
          detail: string
          id?: string
          kind: Database["public"]["Enums"]["wallet_tx_kind"]
          reason?: string | null
          school_enrollment_id?: string | null
          school_fee_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          balance_after?: number
          booking_id?: string | null
          class_booking_id?: string | null
          created_at?: string
          created_by?: string | null
          detail?: string
          id?: string
          kind?: Database["public"]["Enums"]["wallet_tx_kind"]
          reason?: string | null
          school_enrollment_id?: string | null
          school_fee_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallet_transactions_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_class_booking_id_fkey"
            columns: ["class_booking_id"]
            isOneToOne: false
            referencedRelation: "class_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_school_enrollment_id_fkey"
            columns: ["school_enrollment_id"]
            isOneToOne: false
            referencedRelation: "school_enrollments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_school_fee_id_fkey"
            columns: ["school_fee_id"]
            isOneToOne: false
            referencedRelation: "school_fees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wallets: {
        Row: {
          balance: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profile_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallets_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      profile_directory: {
        Row: {
          email: string | null
          first_name: string | null
          id: string | null
          last_name: string | null
        }
        ComputedFields: never
        Insert: {
          email?: string | null
          first_name?: string | null
          id?: string | null
          last_name?: string | null
        }
        Update: {
          email?: string | null
          first_name?: string | null
          id?: string | null
          last_name?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_balances_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      admin_classes: {
        Args: {
          p_from?: string
          p_page?: number
          p_size?: number
          p_sport?: string
          p_status?: string
          p_to?: string
          p_trainer?: string
        }
        Returns: Json
      }
      admin_create_school: {
        Args: {
          p_commission: number
          p_description: string
          p_first_fee_mode: string
          p_name: string
          p_phone: string
          p_sport: string
        }
        Returns: Json
      }
      admin_list_bookings: {
        Args: {
          p_from?: string
          p_page?: number
          p_per_page?: number
          p_search?: string
          p_state?: string
          p_to?: string
        }
        Returns: Json
      }
      admin_lookup_client: {
        Args: { p_dni?: string; p_email?: string }
        Returns: Json
      }
      admin_payout_pending_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      admin_payout_requests: { Args: { p_venue?: string }; Returns: Json }
      admin_points_users: {
        Args: { p_page?: number; p_search?: string; p_size?: number }
        Returns: Json
      }
      admin_school_balances: {
        Args: { p_page?: number; p_school?: string; p_size?: number }
        Returns: Json
      }
      admin_school_payments: {
        Args: {
          p_from?: string
          p_page?: number
          p_school?: string
          p_search?: string
          p_size?: number
          p_to?: string
        }
        Returns: Json
      }
      admin_school_payout_requests: {
        Args: { p_school?: string }
        Returns: Json
      }
      admin_school_students: {
        Args: {
          p_debt?: string
          p_page?: number
          p_school?: string
          p_search?: string
          p_size?: number
          p_status?: string
        }
        Returns: Json
      }
      admin_schools: {
        Args: {
          p_page?: number
          p_search?: string
          p_size?: number
          p_status?: string
        }
        Returns: Json
      }
      admin_set_school_money: {
        Args: {
          p_commission: number
          p_first_fee_mode: string
          p_school: string
        }
        Returns: Json
      }
      admin_set_school_status: {
        Args: { p_reason: string; p_school: string; p_suspend: boolean }
        Returns: Json
      }
      admin_set_slot_commission: {
        Args: { p_percent: number; p_slot: string }
        Returns: Json
      }
      admin_set_sport_categories: {
        Args: { p_names: string[]; p_sport: string }
        Returns: Json
      }
      admin_set_trainer_profile: {
        Args: {
          p_avatar_url: string
          p_bio: string
          p_experience: string
          p_first_name: string
          p_last_name: string
          p_phone: string
          p_trainer: string
        }
        Returns: Json
      }
      admin_set_trainer_published: {
        Args: { p_publish: boolean; p_trainer: string }
        Returns: Json
      }
      admin_set_trainer_sports: {
        Args: { p_sport_ids: string[]; p_trainer: string }
        Returns: Json
      }
      admin_set_trainer_status: {
        Args: { p_reason: string; p_suspend: boolean; p_trainer: string }
        Returns: Json
      }
      admin_trainer_balances: {
        Args: { p_page?: number; p_size?: number; p_trainer?: string }
        Returns: Json
      }
      admin_trainer_detail: { Args: { p_trainer: string }; Returns: Json }
      admin_trainer_payments: {
        Args: {
          p_from?: string
          p_page?: number
          p_search?: string
          p_size?: number
          p_to?: string
          p_trainer?: string
        }
        Returns: Json
      }
      admin_trainer_payout_requests: {
        Args: { p_trainer?: string }
        Returns: Json
      }
      admin_trainer_students: {
        Args: {
          p_page?: number
          p_search?: string
          p_size?: number
          p_trainer: string
        }
        Returns: Json
      }
      admin_trainers: {
        Args: {
          p_page?: number
          p_search?: string
          p_size?: number
          p_status?: string
        }
        Returns: Json
      }
      admin_venue_balances: {
        Args: { p_page?: number; p_size?: number; p_venue?: string }
        Returns: Json
      }
      admin_venue_clients: {
        Args: {
          p_page?: number
          p_search?: string
          p_size?: number
          p_venue: string
        }
        Returns: Json
      }
      admin_venue_payments: {
        Args: {
          p_from?: string
          p_page?: number
          p_search?: string
          p_size?: number
          p_to?: string
          p_venue?: string
        }
        Returns: Json
      }
      admin_wallet_history: {
        Args: {
          p_from?: string
          p_kind?: string
          p_page?: number
          p_size?: number
          p_to?: string
          p_user?: string
          p_venue?: string
        }
        Returns: Json
      }
      age_years: { Args: { p_birth: string }; Returns: number }
      ar_date: { Args: { p_ts: string }; Returns: string }
      ar_day_key: { Args: { ts: string }; Returns: string }
      ar_day_start: { Args: { p_day: string }; Returns: string }
      ar_midnight_utc: { Args: { date_str: string }; Returns: string }
      ar_month: { Args: { p_ts: string }; Returns: string }
      ar_province_codes: { Args: Record<PropertyKey, never>; Returns: string[] }
      ar_province_name: { Args: { p_code: string }; Returns: string }
      book_class: {
        Args: {
          p_by: string
          p_expected: number
          p_minutes: number
          p_sport: string
          p_start: string
          p_trainer: string
          p_user: string
        }
        Returns: Json
      }
      book_class_series: {
        Args: {
          p_by: string
          p_expected: number
          p_minutes: number
          p_pay_mode: string
          p_sport: string
          p_start: string
          p_trainer: string
          p_user: string
        }
        Returns: Json
      }
      booking_label: { Args: { p_booking: string }; Returns: string }
      bt_apply: {
        Args: {
          d_collected: number
          d_commission: number
          d_in_wallets: number
          d_paid: number
          d_pending: number
          d_played: number
          d_spent_net: number
        }
        Returns: undefined
      }
      bt_apply_trainer: {
        Args: {
          d_commission: number
          d_paid: number
          d_pending: number
          d_played: number
        }
        Returns: undefined
      }
      bt_slot: { Args: Record<PropertyKey, never>; Returns: number }
      business_totals_verify: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      calculate_price: {
        Args: { p_facility_id: string; p_start_datetime: string }
        Returns: Json
      }
      can_read_school_receipt: { Args: { p_name: string }; Returns: boolean }
      can_see_school: { Args: { p_school: string }; Returns: boolean }
      can_upload_school_folder: { Args: { p_folder: string }; Returns: boolean }
      cancel_booking: {
        Args: { p_booking: string; p_by: string; p_reason: string }
        Returns: Json
      }
      cancel_class_booking: {
        Args: { p_by: string; p_id: string; p_reason: string }
        Returns: Json
      }
      cancel_recurring_class: {
        Args: { p_by: string; p_id: string; p_reason: string }
        Returns: Json
      }
      cancel_trainer_class: {
        Args: { p_by: string; p_class: string; p_reason: string }
        Returns: Json
      }
      cancel_unpaid_class_bookings: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      claim_class_reminders: { Args: Record<PropertyKey, never>; Returns: Json }
      claim_school_emails: {
        Args: { p_limit?: number }
        Returns: {
          data: Json
          email: string
          first_name: string
          kind: string
        }[]
      }
      claim_school_invitation_emails: {
        Args: { p_limit?: number }
        Returns: {
          email: string
          first_name: string
          has_account: boolean
          invitation_id: string
          invited_by: string
          kind: string
          school_name: string
        }[]
      }
      class_actor_role: {
        Args: { p_by: string; p_owner: string; p_trainer: string }
        Returns: string
      }
      class_booking_do_cancel: {
        Args: { p_by: string; p_id: string; p_reason: string; p_role: string }
        Returns: number
      }
      class_json: { Args: { p_class: string; p_view: string }; Returns: Json }
      class_label: { Args: { p_class: string }; Returns: string }
      class_options: {
        Args: {
          p_day: string
          p_horizon?: number
          p_minutes: number
          p_sport: string
          p_trainer: string
          p_user: string
        }
        Returns: {
          already: boolean
          base: number
          capacity: number
          class_id: string
          commission: number
          end_at: string
          is_group: boolean
          location: string
          slot_id: string
          start_at: string
          taken: number
          total: number
        }[]
      }
      class_take_spot: {
        Args: {
          p_capacity: number
          p_class: string
          p_end: string
          p_is_group: boolean
          p_location: string
          p_minutes: number
          p_slot: string
          p_sport: string
          p_start: string
          p_trainer: string
        }
        Returns: string
      }
      clock_minutes: { Args: { p: string }; Returns: number }
      close_empty_class: {
        Args: { p_by: string; p_class: string }
        Returns: undefined
      }
      complete_past_bookings: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      complete_past_classes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      create_booking_paid: {
        Args: {
          p_by: string
          p_end: string
          p_facility: string
          p_notes: string
          p_start: string
          p_user: string
        }
        Returns: string
      }
      emit_payout_notification: {
        Args: {
          p_admin: boolean
          p_body: string
          p_data: Json
          p_title: string
          p_type: Database["public"]["Enums"]["notification_type"]
          p_venue: string
        }
        Returns: undefined
      }
      emit_trainer_notification: {
        Args: {
          p_actor: string
          p_admin_only: boolean
          p_body: string
          p_body_many: string
          p_data: Json
          p_group: string
          p_title: string
          p_trainer: string
          p_trainer_only: boolean
          p_type: Database["public"]["Enums"]["notification_type"]
        }
        Returns: undefined
      }
      fmt_ar_datetime: { Args: { p_ts: string }; Returns: string }
      fmt_duration: { Args: { p: number }; Returns: string }
      fmt_points: { Args: { p: number }; Returns: string }
      get_active_advertisements: {
        Args: { p_locality?: string }
        Returns: {
          alt_text: string
          id: string
          image_mobile_url: string
          image_url: string
          link_url: string
          scope: string
        }[]
      }
      get_availability: {
        Args: { p_date: string; p_facility_id: string }
        Returns: Json
      }
      get_availability_summary: {
        Args: { p_date?: string; p_sport_id?: string; p_venue_id?: string }
        Returns: Json
      }
      get_my_role: { Args: Record<PropertyKey, never>; Returns: string }
      get_my_venue_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_school_stats: {
        Args: {
          p_from?: string
          p_range?: string
          p_school?: string
          p_to?: string
        }
        Returns: Json
      }
      get_stats: {
        Args: {
          p_from?: string
          p_range?: string
          p_sport_id?: string
          p_status?: string
          p_to?: string
          p_venue_id?: string
        }
        Returns: Json
      }
      get_trainer_stats: {
        Args: {
          p_from?: string
          p_range?: string
          p_sport?: string
          p_to?: string
          p_trainer?: string
        }
        Returns: Json
      }
      guardian_delete_student: { Args: { p_id: string }; Returns: undefined }
      guardian_save_student: {
        Args: {
          p_birth_date: string
          p_dni: string
          p_emergency_name: string
          p_emergency_phone: string
          p_first_name: string
          p_id: string
          p_last_name: string
        }
        Returns: string
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_admin_or_venue_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_facility_bookable: {
        Args: { p_facility_id: string }
        Returns: boolean
      }
      is_venue_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      lock_school_payouts: { Args: { p_school: string }; Returns: undefined }
      lock_trainer_payouts: { Args: { p_trainer: string }; Returns: undefined }
      lock_venue_payouts: { Args: { p_venue: string }; Returns: undefined }
      mark_school_applications_seen: {
        Args: { p_school: string }
        Returns: undefined
      }
      mark_school_feed_seen: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      mark_school_members_seen: {
        Args: { p_school: string }
        Returns: undefined
      }
      my_booking_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      my_class_bookings: {
        Args: { p_page?: number; p_scope?: string; p_size?: number }
        Returns: Json
      }
      my_recurring_classes: { Args: Record<PropertyKey, never>; Returns: Json }
      my_school_alerts: { Args: Record<PropertyKey, never>; Returns: Json }
      my_school_feed: { Args: { p_enrollment: string }; Returns: Json }
      my_school_invitations: { Args: Record<PropertyKey, never>; Returns: Json }
      my_school_kind: {
        Args: { p_school: string }
        Returns: Database["public"]["Enums"]["school_member_kind"]
      }
      my_schools: { Args: Record<PropertyKey, never>; Returns: Json }
      my_students: { Args: Record<PropertyKey, never>; Returns: Json }
      my_trainer_notes: { Args: Record<PropertyKey, never>; Returns: Json }
      my_wallet_history: {
        Args: {
          p_from?: string
          p_kind?: string
          p_page?: number
          p_size?: number
          p_to?: string
        }
        Returns: Json
      }
      owns_venue: { Args: { p_venue_id: string }; Returns: boolean }
      pay_booking: {
        Args: { p_booking: string; p_expected: number; p_user: string }
        Returns: Json
      }
      pay_bookings_batch: {
        Args: { p_bookings: string[]; p_user: string }
        Returns: Json
      }
      pay_class_booking: {
        Args: { p_expected: number; p_id: string; p_user: string }
        Returns: Json
      }
      pay_class_bookings_batch: {
        Args: { p_expected: number; p_ids: string[]; p_user: string }
        Returns: Json
      }
      pay_school: {
        Args: {
          p_amount: number
          p_receipt_path: string
          p_request: string
          p_school: string
          p_transfer_ref: string
        }
        Returns: Json
      }
      pay_trainer: {
        Args: {
          p_amount: number
          p_receipt_path: string
          p_request: string
          p_trainer: string
          p_transfer_ref: string
        }
        Returns: Json
      }
      pay_venue: {
        Args: {
          p_amount: number
          p_receipt_path: string
          p_request: string
          p_transfer_ref: string
          p_venue: string
        }
        Returns: Json
      }
      person_name: { Args: { p_user: string }; Returns: string }
      pricing_default_commission: {
        Args: { p_facility: string }
        Returns: number
      }
      queue_school_admins_email: {
        Args: { p_data: Json; p_kind: string; p_school: string }
        Returns: undefined
      }
      record_class_change: {
        Args: {
          p_cancelled: boolean
          p_cb: string
          p_new_location: string
          p_new_start: string
          p_new_total: number
          p_old_location: string
          p_old_start: string
          p_old_total: number
          p_user: string
        }
        Returns: undefined
      }
      reject_school_payout: {
        Args: { p_reason: string; p_request: string }
        Returns: Json
      }
      reject_trainer_payout: {
        Args: { p_reason: string; p_request: string }
        Returns: Json
      }
      reject_venue_payout: {
        Args: { p_reason: string; p_request: string }
        Returns: Json
      }
      reprice_pending_recurring: {
        Args: { p_facility_id: string }
        Returns: number
      }
      reprice_slot_class_bookings: {
        Args: { p_old_day: number; p_old_start: string; p_slot: string }
        Returns: number
      }
      request_school_payout: {
        Args: { p_amount?: number; p_school: string }
        Returns: Json
      }
      request_trainer_payout: { Args: { p_amount?: number }; Returns: Json }
      request_venue_payout: { Args: { p_amount?: number }; Returns: Json }
      require_school_admin: { Args: { p_school: string }; Returns: string }
      require_school_member: { Args: { p_school: string }; Returns: string }
      require_trainer: { Args: Record<PropertyKey, never>; Returns: string }
      school_answer_invitation: {
        Args: { p_accept: boolean; p_id: string }
        Returns: Json
      }
      school_applications: { Args: { p_school: string }; Returns: Json }
      school_apply: {
        Args: {
          p_answers: Json
          p_division: string
          p_expected: number
          p_student: string
        }
        Returns: Json
      }
      school_attendance_json: {
        Args: { p_enrollment: string; p_only_shared: boolean }
        Returns: Json
      }
      school_balance_info: {
        Args: { p_school: string }
        Returns: Record<string, unknown>
      }
      school_calendar: {
        Args: {
          p_days?: number
          p_division?: string
          p_from: string
          p_school: string
        }
        Returns: Json
      }
      school_cancel_invitation: { Args: { p_id: string }; Returns: Json }
      school_class_detail: {
        Args: { p_date: string; p_division: string; p_start: string }
        Returns: Json
      }
      school_decide: {
        Args: {
          p_approve: boolean
          p_division: string
          p_enrollment: string
          p_reason: string
        }
        Returns: Json
      }
      school_delete_division: { Args: { p_division: string }; Returns: Json }
      school_delete_observation: { Args: { p_id: string }; Returns: undefined }
      school_delete_schedule: { Args: { p_id: string }; Returns: Json }
      school_delete_teacher: { Args: { p_id: string }; Returns: Json }
      school_division_taken: { Args: { p_division: string }; Returns: number }
      school_drop: { Args: { p_enrollment: string }; Returns: Json }
      school_enrollment_label: {
        Args: { p_enrollment: string }
        Returns: string
      }
      school_ensure_class: {
        Args: { p_date: string; p_division: string; p_start: string }
        Returns: string
      }
      school_fee_amounts: {
        Args: {
          p_fee: number
          p_from: string
          p_percent: number
          p_prorated: boolean
        }
        Returns: Record<string, unknown>
      }
      school_fee_do_pay: {
        Args: { p_by: string; p_fee: string }
        Returns: number
      }
      school_fee_email_data: { Args: { p_fee: string }; Returns: Json }
      school_fees_daily: { Args: Record<PropertyKey, never>; Returns: Json }
      school_final_fee: {
        Args: { p_fee: number; p_percent: number }
        Returns: number
      }
      school_image_ok: {
        Args: { p_school: string; p_url: string }
        Returns: boolean
      }
      school_in_roster: {
        Args: { p_date: string; p_division: string; p_enrollment: string }
        Returns: boolean
      }
      school_invite_member: {
        Args: {
          p_dni: string
          p_email: string
          p_kind: string
          p_school: string
        }
        Returns: Json
      }
      school_is_public: { Args: { p_school: string }; Returns: boolean }
      school_mark_attendance: {
        Args: {
          p_date: string
          p_division: string
          p_items: Json
          p_start: string
        }
        Returns: Json
      }
      school_move_student: {
        Args: { p_division: string; p_enrollment: string }
        Returns: Json
      }
      school_my_panel: { Args: { p_school: string }; Returns: Json }
      school_notify_division: {
        Args: { p_data: Json; p_division: string; p_kind: string }
        Returns: undefined
      }
      school_of_division: { Args: { p_division: string }; Returns: string }
      school_panel_json: { Args: { p_school: string }; Returns: Json }
      school_pay_fee: {
        Args: { p_expected: number; p_fee: string }
        Returns: Json
      }
      school_public_profile: { Args: { p_school: string }; Returns: Json }
      school_publish_problems: { Args: { p_school: string }; Returns: string[] }
      school_recheck_published: {
        Args: { p_school: string }
        Returns: undefined
      }
      school_release_hold: {
        Args: {
          p_amount: number
          p_by: string
          p_detail: string
          p_enrollment: string
        }
        Returns: number
      }
      school_roster_count: {
        Args: { p_date: string; p_division: string }
        Returns: number
      }
      school_save_activity: {
        Args: {
          p_date: string
          p_division: string
          p_shared: boolean
          p_start: string
          p_text: string
        }
        Returns: Json
      }
      school_save_division: {
        Args: {
          p_age_from: number
          p_age_to: number
          p_capacity: number
          p_id: string
          p_is_active: boolean
          p_location: string
          p_monthly_fee: number
          p_name: string
          p_school: string
          p_teacher_ids: string[]
          p_venue_id: string
          p_whatsapp: string
        }
        Returns: Json
      }
      school_save_observation: {
        Args: {
          p_body: string
          p_enrollment: string
          p_id: string
          p_shared: boolean
        }
        Returns: Json
      }
      school_save_questions: {
        Args: { p_questions: Json; p_school: string }
        Returns: Json
      }
      school_save_schedule: {
        Args: {
          p_day: number
          p_division: string
          p_end: string
          p_id: string
          p_start: string
        }
        Returns: Json
      }
      school_save_teacher: {
        Args: {
          p_division_ids: string[]
          p_first_name: string
          p_id: string
          p_last_name: string
          p_member_user_id: string
          p_phone: string
          p_photo_url: string
          p_school: string
        }
        Returns: Json
      }
      school_set_auto_pay: {
        Args: { p_auto: boolean; p_enrollment: string }
        Returns: Json
      }
      school_set_member: {
        Args: { p_kind: string; p_school: string; p_user: string }
        Returns: Json
      }
      school_set_published: {
        Args: { p_publish: boolean; p_school: string }
        Returns: Json
      }
      school_student_tracking: { Args: { p_enrollment: string }; Returns: Json }
      school_students: {
        Args: {
          p_division?: string
          p_school: string
          p_search?: string
          p_status?: string
        }
        Returns: Json
      }
      school_suspend_class: {
        Args: {
          p_date: string
          p_division: string
          p_reason: string
          p_start: string
          p_suspend: boolean
        }
        Returns: Json
      }
      school_update_profile: {
        Args: {
          p_description: string
          p_logo_url: string
          p_name: string
          p_phone: string
          p_school: string
          p_whatsapp: string
        }
        Returns: Json
      }
      school_wallet: {
        Args: {
          p_from?: string
          p_kind?: string
          p_page?: number
          p_school: string
          p_size?: number
          p_to?: string
        }
        Returns: Json
      }
      school_withdraw: { Args: { p_enrollment: string }; Returns: Json }
      search_schools: {
        Args: { p_page?: number; p_search?: string; p_size?: number }
        Returns: Json
      }
      search_trainers: {
        Args: {
          p_audience?: string
          p_category?: string
          p_dow?: number
          p_locality?: string
          p_page?: number
          p_size?: number
          p_sport?: string
        }
        Returns: Json
      }
      server_now: { Args: Record<PropertyKey, never>; Returns: string }
      set_user_role: {
        Args: { p_role: string; p_user_id: string; p_venue_id?: string }
        Returns: Json
      }
      system_cancel_class_booking: {
        Args: { p_cb: string; p_reason: string }
        Returns: undefined
      }
      trainer_add_block: {
        Args: { p_end: string; p_reason: string; p_start: string }
        Returns: Json
      }
      trainer_apply_sports: {
        Args: { p_sport_ids: string[]; p_trainer: string }
        Returns: undefined
      }
      trainer_availability: {
        Args: {
          p_date: string
          p_minutes: number
          p_sport: string
          p_trainer: string
        }
        Returns: Json
      }
      trainer_available_days: {
        Args: { p_minutes: number; p_sport: string; p_trainer: string }
        Returns: Json
      }
      trainer_balance_info: {
        Args: { p_trainer: string }
        Returns: Record<string, unknown>
      }
      trainer_delete_block: { Args: { p_id: string }; Returns: Json }
      trainer_delete_slot: { Args: { p_id: string }; Returns: Json }
      trainer_delete_student_note: {
        Args: { p_id: string }
        Returns: undefined
      }
      trainer_final_rate: {
        Args: { p_percent: number; p_rate: number }
        Returns: number
      }
      trainer_has_student: {
        Args: { p_student: string; p_trainer: string }
        Returns: boolean
      }
      trainer_is_public: { Args: { p_trainer: string }; Returns: boolean }
      trainer_list_student_notes: { Args: { p_student: string }; Returns: Json }
      trainer_my_classes: {
        Args: { p_page?: number; p_scope?: string; p_size?: number }
        Returns: Json
      }
      trainer_my_panel: { Args: Record<PropertyKey, never>; Returns: Json }
      trainer_panel_json: {
        Args: { p_trainer: string; p_with_commission: boolean }
        Returns: Json
      }
      trainer_public_profile: { Args: { p_trainer: string }; Returns: Json }
      trainer_publish_problems: {
        Args: { p_trainer: string }
        Returns: string[]
      }
      trainer_save_slot: {
        Args: {
          p_audience?: string
          p_category_ids?: string[]
          p_day: number
          p_durations: number[]
          p_end: string
          p_id: string
          p_locality_code?: string
          p_location: string
          p_max_students: number
          p_rate_group: number
          p_rate_individual: number
          p_sport_ids: string[]
          p_start: string
          p_venue_id?: string
        }
        Returns: Json
      }
      trainer_save_student_note: {
        Args: { p_body: string; p_id: string; p_student: string }
        Returns: string
      }
      trainer_set_published: { Args: { p_publish: boolean }; Returns: Json }
      trainer_slots_overlap: {
        Args: {
          d1: number
          d2: number
          e1: string
          e2: string
          s1: string
          s2: string
        }
        Returns: boolean
      }
      trainer_students: { Args: { p_search?: string }; Returns: Json }
      trainer_upsert_profile: {
        Args: { p_bio: string; p_experience: string; p_sport_ids: string[] }
        Returns: Json
      }
      trainer_wallet: {
        Args: {
          p_from?: string
          p_kind?: string
          p_page?: number
          p_size?: number
          p_to?: string
          p_trainer?: string
        }
        Returns: Json
      }
      venue_admin_can_see_profile: {
        Args: { p_profile_id: string }
        Returns: boolean
      }
      venue_balance_info: {
        Args: { p_venue: string }
        Returns: Record<string, unknown>
      }
      venue_place_label: {
        Args: { p_address: string; p_city: string; p_name: string }
        Returns: string
      }
      venue_wallet: {
        Args: {
          p_from?: string
          p_kind?: string
          p_page?: number
          p_size?: number
          p_to?: string
          p_venue?: string
        }
        Returns: Json
      }
      wallet_admin_adjust: {
        Args: { p_amount: number; p_reason: string; p_user: string }
        Returns: Json
      }
      wallet_apply: {
        Args: {
          p_amount: number
          p_booking: string
          p_by: string
          p_detail: string
          p_kind: Database["public"]["Enums"]["wallet_tx_kind"]
          p_reason: string
          p_user: string
        }
        Returns: number
      }
      wallet_apply_class: {
        Args: {
          p_amount: number
          p_by: string
          p_class_booking: string
          p_detail: string
          p_kind: Database["public"]["Enums"]["wallet_tx_kind"]
          p_user: string
        }
        Returns: number
      }
      wallet_apply_school: {
        Args: {
          p_amount: number
          p_by: string
          p_detail: string
          p_enrollment: string
          p_fee: string
          p_kind: Database["public"]["Enums"]["wallet_tx_kind"]
          p_user: string
        }
        Returns: number
      }
      whatsapp_group_ok: { Args: { p_url: string }; Returns: boolean }
    }
    Enums: {
      billing_type: "PER_SESSION" | "MONTHLY"
      booking_status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED"
      class_status: "OPEN" | "CANCELLED" | "COMPLETED"
      notification_type:
        | "BOOKING_CREATED"
        | "BOOKING_PAID"
        | "BOOKING_CANCELLED"
        | "BOOKING_AUTO_CANCELLED"
        | "RECURRING_CREATED"
        | "NEW_CLIENT"
        | "COMMISSION_EARNED"
        | "VENUE_OR_FACILITY_CREATED"
        | "USER_REGISTERED"
        | "PAYOUT_REQUESTED"
        | "PAYOUT_PAID"
        | "PAYOUT_REJECTED"
        | "TRAINER_PUBLISHED"
        | "CLASS_BOOKED"
        | "CLASS_CANCELLED"
        | "CLASS_AUTO_CANCELLED"
        | "CLASS_REMINDER"
        | "TRAINER_PAYOUT_REQUESTED"
        | "TRAINER_PAYOUT_PAID"
        | "TRAINER_PAYOUT_REJECTED"
        | "SCHOOL_PAYOUT_REQUESTED"
        | "SCHOOL_APPLICATION"
      payment_status: "PENDING" | "PAID"
      payout_request_status: "PENDING" | "PAID" | "REJECTED"
      role: "CLIENT" | "ADMIN" | "VENUE_ADMIN" | "TRAINER"
      school_attendance_status: "PRESENT" | "ABSENT" | "EXCUSED"
      school_class_status: "NORMAL" | "SUSPENDED"
      school_enrollment_status:
        | "PENDING"
        | "WAITLIST"
        | "ACTIVE"
        | "REJECTED"
        | "WITHDRAWN"
        | "DROPPED"
      school_fee_status: "PENDING" | "PAID" | "OVERDUE" | "VOID"
      school_first_fee_mode: "FULL" | "PRORATED"
      school_invitation_status:
        | "PENDING"
        | "ACCEPTED"
        | "REJECTED"
        | "CANCELLED"
      school_ledger_kind: "FEE_CREDIT" | "SETTLEMENT"
      school_member_kind: "ADMIN" | "TEACHER"
      school_status: "DRAFT" | "PUBLISHED" | "SUSPENDED"
      trainer_ledger_kind: "CLASS_CREDIT" | "SETTLEMENT"
      trainer_status: "DRAFT" | "PUBLISHED" | "SUSPENDED"
      venue_ledger_kind: "BOOKING_CREDIT" | "SETTLEMENT"
      wallet_tx_kind:
        | "TOPUP"
        | "ADJUSTMENT"
        | "BOOKING_PAYMENT"
        | "BOOKING_REFUND"
        | "SCHOOL_HOLD"
        | "SCHOOL_HOLD_REFUND"
        | "SCHOOL_FEE_PAYMENT"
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
      billing_type: ["PER_SESSION", "MONTHLY"],
      booking_status: ["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"],
      class_status: ["OPEN", "CANCELLED", "COMPLETED"],
      notification_type: [
        "BOOKING_CREATED",
        "BOOKING_PAID",
        "BOOKING_CANCELLED",
        "BOOKING_AUTO_CANCELLED",
        "RECURRING_CREATED",
        "NEW_CLIENT",
        "COMMISSION_EARNED",
        "VENUE_OR_FACILITY_CREATED",
        "USER_REGISTERED",
        "PAYOUT_REQUESTED",
        "PAYOUT_PAID",
        "PAYOUT_REJECTED",
        "TRAINER_PUBLISHED",
        "CLASS_BOOKED",
        "CLASS_CANCELLED",
        "CLASS_AUTO_CANCELLED",
        "CLASS_REMINDER",
        "TRAINER_PAYOUT_REQUESTED",
        "TRAINER_PAYOUT_PAID",
        "TRAINER_PAYOUT_REJECTED",
        "SCHOOL_PAYOUT_REQUESTED",
        "SCHOOL_APPLICATION",
      ],
      payment_status: ["PENDING", "PAID"],
      payout_request_status: ["PENDING", "PAID", "REJECTED"],
      role: ["CLIENT", "ADMIN", "VENUE_ADMIN", "TRAINER"],
      school_attendance_status: ["PRESENT", "ABSENT", "EXCUSED"],
      school_class_status: ["NORMAL", "SUSPENDED"],
      school_enrollment_status: [
        "PENDING",
        "WAITLIST",
        "ACTIVE",
        "REJECTED",
        "WITHDRAWN",
        "DROPPED",
      ],
      school_fee_status: ["PENDING", "PAID", "OVERDUE", "VOID"],
      school_first_fee_mode: ["FULL", "PRORATED"],
      school_invitation_status: [
        "PENDING",
        "ACCEPTED",
        "REJECTED",
        "CANCELLED",
      ],
      school_ledger_kind: ["FEE_CREDIT", "SETTLEMENT"],
      school_member_kind: ["ADMIN", "TEACHER"],
      school_status: ["DRAFT", "PUBLISHED", "SUSPENDED"],
      trainer_ledger_kind: ["CLASS_CREDIT", "SETTLEMENT"],
      trainer_status: ["DRAFT", "PUBLISHED", "SUSPENDED"],
      venue_ledger_kind: ["BOOKING_CREDIT", "SETTLEMENT"],
      wallet_tx_kind: [
        "TOPUP",
        "ADJUSTMENT",
        "BOOKING_PAYMENT",
        "BOOKING_REFUND",
        "SCHOOL_HOLD",
        "SCHOOL_HOLD_REFUND",
        "SCHOOL_FEE_PAYMENT",
      ],
    },
  },
} as const
