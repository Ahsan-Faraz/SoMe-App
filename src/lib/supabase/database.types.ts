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
      admin_records: {
        Row: {
          community_id: string
          notes: string | null
          real_name_1: string | null
          real_name_2: string | null
          scope_id: string
          state_1: number | null
          state_2: number | null
          state_3: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          community_id: string
          notes?: string | null
          real_name_1?: string | null
          real_name_2?: string | null
          scope_id: string
          state_1?: number | null
          state_2?: number | null
          state_3?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          community_id?: string
          notes?: string | null
          real_name_1?: string | null
          real_name_2?: string | null
          scope_id?: string
          state_1?: number | null
          state_2?: number | null
          state_3?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_records_community_id_user_id_fkey"
            columns: ["community_id", "user_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
        ]
      }
      ads: {
        Row: {
          body: string
          community_id: string
          district_id: string | null
          headline: string
          id: string
          looking_for: string[]
          photo_id: string | null
          place: string
          published_at: string
          search_text: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          community_id: string
          district_id?: string | null
          headline: string
          id?: string
          looking_for: string[]
          photo_id?: string | null
          place?: string
          published_at?: string
          search_text?: never
          updated_at?: string | null
          user_id: string
        }
        Update: {
          body?: string
          community_id?: string
          district_id?: string | null
          headline?: string
          id?: string
          looking_for?: string[]
          photo_id?: string | null
          place?: string
          published_at?: string
          search_text?: never
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ads_community_id_district_id_fkey"
            columns: ["community_id", "district_id"]
            isOneToOne: false
            referencedRelation: "community_options"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "ads_community_id_photo_id_fkey"
            columns: ["community_id", "photo_id"]
            isOneToOne: false
            referencedRelation: "photos"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "ads_community_id_user_id_fkey"
            columns: ["community_id", "user_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
        ]
      }
      album_attempts: {
        Row: {
          album_id: string
          failures: number
          since: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          album_id: string
          failures: number
          since: string
          user_id: string
        }
        Update: {
          album_id?: string
          failures?: number
          since?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "album_attempts_album_id_fkey"
            columns: ["album_id"]
            isOneToOne: false
            referencedRelation: "albums"
            referencedColumns: ["id"]
          },
        ]
      }
      album_grants: {
        Row: {
          album_id: string
          until: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          album_id: string
          until: string
          user_id: string
        }
        Update: {
          album_id?: string
          until?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "album_grants_album_id_fkey"
            columns: ["album_id"]
            isOneToOne: false
            referencedRelation: "albums"
            referencedColumns: ["id"]
          },
        ]
      }
      album_photos: {
        Row: {
          album_id: string
          community_id: string
          photo_id: string
          position: number
        }
        ComputedFields: never
        Insert: {
          album_id: string
          community_id: string
          photo_id: string
          position: number
        }
        Update: {
          album_id?: string
          community_id?: string
          photo_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "album_photos_album_id_fkey"
            columns: ["album_id"]
            isOneToOne: false
            referencedRelation: "albums"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "album_photos_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: true
            referencedRelation: "photos"
            referencedColumns: ["id"]
          },
        ]
      }
      albums: {
        Row: {
          community_id: string
          created_at: string
          id: string
          name: string
          owner_id: string
          password_hash: string | null
        }
        ComputedFields: never
        Insert: {
          community_id: string
          created_at?: string
          id?: string
          name: string
          owner_id: string
          password_hash?: string | null
        }
        Update: {
          community_id?: string
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          password_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "albums_community_id_owner_id_fkey"
            columns: ["community_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
        ]
      }
      application_drafts: {
        Row: {
          community_id: string
          id_photo_id: string | null
          message: string | null
          photo_id: string | null
          real_name_1: string | null
          real_name_2: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          community_id: string
          id_photo_id?: string | null
          message?: string | null
          photo_id?: string | null
          real_name_1?: string | null
          real_name_2?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          community_id?: string
          id_photo_id?: string | null
          message?: string | null
          photo_id?: string | null
          real_name_1?: string | null
          real_name_2?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_drafts_community_id_id_photo_id_fkey"
            columns: ["community_id", "id_photo_id"]
            isOneToOne: false
            referencedRelation: "photos"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "application_drafts_community_id_photo_id_fkey"
            columns: ["community_id", "photo_id"]
            isOneToOne: false
            referencedRelation: "photos"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "application_drafts_community_id_user_id_fkey"
            columns: ["community_id", "user_id"]
            isOneToOne: true
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
        ]
      }
      applications: {
        Row: {
          chat_id: string | null
          community_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          id_photo_id: string | null
          media_deleted_at: string | null
          message: string | null
          photo_id: string | null
          real_name_1: string | null
          real_name_2: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id?: string | null
          community_id: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          id_photo_id?: string | null
          media_deleted_at?: string | null
          message?: string | null
          photo_id?: string | null
          real_name_1?: string | null
          real_name_2?: string | null
          status?: string
          user_id: string
        }
        Update: {
          chat_id?: string | null
          community_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          id_photo_id?: string | null
          media_deleted_at?: string | null
          message?: string | null
          photo_id?: string | null
          real_name_1?: string | null
          real_name_2?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_chat_fk"
            columns: ["community_id", "chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "applications_community_id_photo_id_fkey"
            columns: ["community_id", "photo_id"]
            isOneToOne: false
            referencedRelation: "photos"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "applications_community_id_user_id_fkey"
            columns: ["community_id", "user_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
          {
            foreignKeyName: "applications_id_photo_fk"
            columns: ["community_id", "id_photo_id"]
            isOneToOne: false
            referencedRelation: "photos"
            referencedColumns: ["community_id", "id"]
          },
        ]
      }
      blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          community_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          community_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          community_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocks_community_id_blocked_id_fkey"
            columns: ["community_id", "blocked_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
          {
            foreignKeyName: "blocks_community_id_blocker_id_fkey"
            columns: ["community_id", "blocker_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
        ]
      }
      chat_members: {
        Row: {
          chat_id: string
          community_id: string
          joined_at: string
          last_read_seq: number
          role: string
          user_id: string
          visible_from_seq: number
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          community_id: string
          joined_at?: string
          last_read_seq?: number
          role?: string
          user_id: string
          visible_from_seq?: number
        }
        Update: {
          chat_id?: string
          community_id?: string
          joined_at?: string
          last_read_seq?: number
          role?: string
          user_id?: string
          visible_from_seq?: number
        }
        Relationships: [
          {
            foreignKeyName: "chat_members_community_id_chat_id_fkey"
            columns: ["community_id", "chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "chat_members_community_id_user_id_fkey"
            columns: ["community_id", "user_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
        ]
      }
      chats: {
        Row: {
          allow_commenting: boolean
          allow_post_editing: boolean
          allow_posting: boolean
          allow_reactions: boolean
          application_text: string | null
          calendar: boolean
          community_id: string
          created_at: string
          created_by: string
          direct_join: boolean
          dm_user_a: string | null
          dm_user_b: string | null
          headline: string | null
          history: boolean
          icon_path: string | null
          id: string
          keep_application_images: boolean
          kind: string
          last_message_at: string | null
          last_message_preview: string | null
          last_seq: number
          listed: boolean
          member_list: boolean
          name: string | null
          require_app_image: boolean
          require_app_names: boolean
          require_app_text: boolean
          state_label_1: string | null
          state_label_2: string | null
          state_label_3: string | null
          visible_in_search: boolean
        }
        ComputedFields: never
        Insert: {
          allow_commenting?: boolean
          allow_post_editing?: boolean
          allow_posting?: boolean
          allow_reactions?: boolean
          application_text?: string | null
          calendar?: boolean
          community_id: string
          created_at?: string
          created_by: string
          direct_join?: boolean
          dm_user_a?: string | null
          dm_user_b?: string | null
          headline?: string | null
          history?: boolean
          icon_path?: string | null
          id?: string
          keep_application_images?: boolean
          kind: string
          last_message_at?: string | null
          last_message_preview?: string | null
          last_seq?: number
          listed?: boolean
          member_list?: boolean
          name?: string | null
          require_app_image?: boolean
          require_app_names?: boolean
          require_app_text?: boolean
          state_label_1?: string | null
          state_label_2?: string | null
          state_label_3?: string | null
          visible_in_search?: boolean
        }
        Update: {
          allow_commenting?: boolean
          allow_post_editing?: boolean
          allow_posting?: boolean
          allow_reactions?: boolean
          application_text?: string | null
          calendar?: boolean
          community_id?: string
          created_at?: string
          created_by?: string
          direct_join?: boolean
          dm_user_a?: string | null
          dm_user_b?: string | null
          headline?: string | null
          history?: boolean
          icon_path?: string | null
          id?: string
          keep_application_images?: boolean
          kind?: string
          last_message_at?: string | null
          last_message_preview?: string | null
          last_seq?: number
          listed?: boolean
          member_list?: boolean
          name?: string | null
          require_app_image?: boolean
          require_app_names?: boolean
          require_app_text?: boolean
          state_label_1?: string | null
          state_label_2?: string | null
          state_label_3?: string | null
          visible_in_search?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "chats_community_id_dm_user_a_fkey"
            columns: ["community_id", "dm_user_a"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
          {
            foreignKeyName: "chats_community_id_dm_user_b_fkey"
            columns: ["community_id", "dm_user_b"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
          {
            foreignKeyName: "chats_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      communities: {
        Row: {
          about: string[]
          about_path: string | null
          application_text: string | null
          application_text_2: string | null
          application_text_3: string | null
          application_text_4: string | null
          color_scheme: string
          created_at: string
          default_locale: string
          direct_join: boolean
          domain: string | null
          headline: string
          hero_path: string | null
          id: string
          keep_application_images: boolean
          like_texts: NonNullable<Json>
          listed: boolean
          name: string
          privacy_text: string | null
          privacy_version: string
          require_age_18: boolean
          require_app_image: boolean
          require_app_names: boolean
          require_app_text: boolean
          require_identity: boolean
          required_builtins: string[]
          show_age: boolean
          show_country: boolean
          show_district: boolean
          show_links: boolean
          show_looking_for: boolean
          show_photo: boolean
          show_place: boolean
          show_score: boolean
          show_visibility: boolean
          site: string
          slug: string
          start_title: string | null
          state_label_1: string | null
          state_label_2: string | null
          state_label_3: string | null
          terms_text: string | null
          welcome_message: string | null
        }
        ComputedFields: never
        Insert: {
          about?: string[]
          about_path?: string | null
          application_text?: string | null
          application_text_2?: string | null
          application_text_3?: string | null
          application_text_4?: string | null
          color_scheme?: string
          created_at?: string
          default_locale?: string
          direct_join?: boolean
          domain?: string | null
          headline: string
          hero_path?: string | null
          id?: string
          keep_application_images?: boolean
          like_texts?: NonNullable<Json>
          listed?: boolean
          name: string
          privacy_text?: string | null
          privacy_version?: string
          require_age_18?: boolean
          require_app_image?: boolean
          require_app_names?: boolean
          require_app_text?: boolean
          require_identity?: boolean
          required_builtins?: string[]
          show_age?: boolean
          show_country?: boolean
          show_district?: boolean
          show_links?: boolean
          show_looking_for?: boolean
          show_photo?: boolean
          show_place?: boolean
          show_score?: boolean
          show_visibility?: boolean
          site?: string
          slug: string
          start_title?: string | null
          state_label_1?: string | null
          state_label_2?: string | null
          state_label_3?: string | null
          terms_text?: string | null
          welcome_message?: string | null
        }
        Update: {
          about?: string[]
          about_path?: string | null
          application_text?: string | null
          application_text_2?: string | null
          application_text_3?: string | null
          application_text_4?: string | null
          color_scheme?: string
          created_at?: string
          default_locale?: string
          direct_join?: boolean
          domain?: string | null
          headline?: string
          hero_path?: string | null
          id?: string
          keep_application_images?: boolean
          like_texts?: NonNullable<Json>
          listed?: boolean
          name?: string
          privacy_text?: string | null
          privacy_version?: string
          require_age_18?: boolean
          require_app_image?: boolean
          require_app_names?: boolean
          require_app_text?: boolean
          require_identity?: boolean
          required_builtins?: string[]
          show_age?: boolean
          show_country?: boolean
          show_district?: boolean
          show_links?: boolean
          show_looking_for?: boolean
          show_photo?: boolean
          show_place?: boolean
          show_score?: boolean
          show_visibility?: boolean
          site?: string
          slug?: string
          start_title?: string | null
          state_label_1?: string | null
          state_label_2?: string | null
          state_label_3?: string | null
          terms_text?: string | null
          welcome_message?: string | null
        }
        Relationships: []
      }
      community_options: {
        Row: {
          active: boolean
          community_id: string
          created_at: string
          id: string
          label: NonNullable<Json>
          list: string
          parent_id: string | null
          position: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          community_id: string
          created_at?: string
          id?: string
          label: NonNullable<Json>
          list: string
          parent_id?: string | null
          position: number
        }
        Update: {
          active?: boolean
          community_id?: string
          created_at?: string
          id?: string
          label?: NonNullable<Json>
          list?: string
          parent_id?: string | null
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "community_options_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "community_options_parent_fk"
            columns: ["community_id", "parent_id"]
            isOneToOne: false
            referencedRelation: "community_options"
            referencedColumns: ["community_id", "id"]
          },
        ]
      }
      events: {
        Row: {
          body: string
          chat_id: string
          community_id: string
          created_at: string
          created_by: string | null
          headline: string
          id: string
          on_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          chat_id: string
          community_id: string
          created_at?: string
          created_by?: string | null
          headline: string
          id?: string
          on_date: string
          updated_at?: string
        }
        Update: {
          body?: string
          chat_id?: string
          community_id?: string
          created_at?: string
          created_by?: string | null
          headline?: string
          id?: string
          on_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_community_id_chat_id_fkey"
            columns: ["community_id", "chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "events_community_id_created_by_fkey"
            columns: ["community_id", "created_by"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
        ]
      }
      group_info_posts: {
        Row: {
          body: string
          chat_id: string
          community_id: string
          headline: string
          n: number
        }
        ComputedFields: never
        Insert: {
          body?: string
          chat_id: string
          community_id: string
          headline: string
          n: number
        }
        Update: {
          body?: string
          chat_id?: string
          community_id?: string
          headline?: string
          n?: number
        }
        Relationships: [
          {
            foreignKeyName: "group_info_posts_community_id_chat_id_fkey"
            columns: ["community_id", "chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["community_id", "id"]
          },
        ]
      }
      logins: {
        Row: {
          created_at: string
          email: string
          site: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          site: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string
          site?: string
          user_id?: string
        }
        Relationships: []
      }
      member_consents: {
        Row: {
          community_id: string
          given_at: string
          kind: string
          user_id: string
          version: string
        }
        ComputedFields: never
        Insert: {
          community_id: string
          given_at?: string
          kind: string
          user_id: string
          version: string
        }
        Update: {
          community_id?: string
          given_at?: string
          kind?: string
          user_id?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_consents_community_id_user_id_fkey"
            columns: ["community_id", "user_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
        ]
      }
      members: {
        Row: {
          ad_filter: NonNullable<Json>
          can_create_groups: boolean
          community_id: string
          country_id: string | null
          created_at: string
          district_id: string | null
          is_system: boolean
          last_login_at: string | null
          locale: string | null
          looking_for: string[]
          photo_id: string | null
          place: string | null
          role: string
          score: number
          search_filter: NonNullable<Json>
          state: string
          status_id: string | null
          user_id: string
          username: string
          visible_in_search: boolean
        }
        ComputedFields: never
        Insert: {
          ad_filter?: NonNullable<Json>
          can_create_groups?: boolean
          community_id: string
          country_id?: string | null
          created_at?: string
          district_id?: string | null
          is_system?: boolean
          last_login_at?: string | null
          locale?: string | null
          looking_for?: string[]
          photo_id?: string | null
          place?: string | null
          role?: string
          score?: number
          search_filter?: NonNullable<Json>
          state?: string
          status_id?: string | null
          user_id: string
          username: string
          visible_in_search?: boolean
        }
        Update: {
          ad_filter?: NonNullable<Json>
          can_create_groups?: boolean
          community_id?: string
          country_id?: string | null
          created_at?: string
          district_id?: string | null
          is_system?: boolean
          last_login_at?: string | null
          locale?: string | null
          looking_for?: string[]
          photo_id?: string | null
          place?: string | null
          role?: string
          score?: number
          search_filter?: NonNullable<Json>
          state?: string
          status_id?: string | null
          user_id?: string
          username?: string
          visible_in_search?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "members_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "members_country_fk"
            columns: ["community_id", "country_id"]
            isOneToOne: false
            referencedRelation: "community_options"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "members_district_fk"
            columns: ["community_id", "district_id"]
            isOneToOne: false
            referencedRelation: "community_options"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "members_photo_fk"
            columns: ["community_id", "photo_id"]
            isOneToOne: false
            referencedRelation: "photos"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "members_status_fk"
            columns: ["community_id", "status_id"]
            isOneToOne: false
            referencedRelation: "community_options"
            referencedColumns: ["community_id", "id"]
          },
        ]
      }
      messages: {
        Row: {
          author_id: string
          body: string | null
          chat_id: string
          client_id: string | null
          community_id: string
          created_at: string
          edited_at: string | null
          kind: string
          photo_id: string | null
          reactions: NonNullable<Json>
          reply_snippet: string | null
          reply_to_seq: number | null
          seq: number
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body?: string | null
          chat_id: string
          client_id?: string | null
          community_id: string
          created_at?: string
          edited_at?: string | null
          kind?: string
          photo_id?: string | null
          reactions?: NonNullable<Json>
          reply_snippet?: string | null
          reply_to_seq?: number | null
          seq: number
        }
        Update: {
          author_id?: string
          body?: string | null
          chat_id?: string
          client_id?: string | null
          community_id?: string
          created_at?: string
          edited_at?: string | null
          kind?: string
          photo_id?: string | null
          reactions?: NonNullable<Json>
          reply_snippet?: string | null
          reply_to_seq?: number | null
          seq?: number
        }
        Relationships: [
          {
            foreignKeyName: "messages_community_id_author_id_fkey"
            columns: ["community_id", "author_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
          {
            foreignKeyName: "messages_community_id_chat_id_fkey"
            columns: ["community_id", "chat_id"]
            isOneToOne: false
            referencedRelation: "chats"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "messages_photo_fk"
            columns: ["community_id", "photo_id"]
            isOneToOne: false
            referencedRelation: "photos"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "messages_reply_fk"
            columns: ["chat_id", "reply_to_seq"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["chat_id", "seq"]
          },
        ]
      }
      notes: {
        Row: {
          author_id: string
          body: string
          community_id: string
          stars: number | null
          subject_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body?: string
          community_id: string
          stars?: number | null
          subject_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          body?: string
          community_id?: string
          stars?: number | null
          subject_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notes_community_id_author_id_fkey"
            columns: ["community_id", "author_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
          {
            foreignKeyName: "notes_community_id_subject_id_fkey"
            columns: ["community_id", "subject_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
        ]
      }
      photos: {
        Row: {
          bucket: string
          community_id: string
          created_at: string
          height: number | null
          id: string
          owner_id: string
          path: string
          purpose: string
          taken_at: string | null
          taken_in_app: boolean
          thumb_path: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          bucket: string
          community_id: string
          created_at?: string
          height?: number | null
          id?: string
          owner_id: string
          path: string
          purpose: string
          taken_at?: string | null
          taken_in_app?: boolean
          thumb_path: string
          width?: number | null
        }
        Update: {
          bucket?: string
          community_id?: string
          created_at?: string
          height?: number | null
          id?: string
          owner_id?: string
          path?: string
          purpose?: string
          taken_at?: string | null
          taken_in_app?: boolean
          thumb_path?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "photos_community_id_owner_id_fkey"
            columns: ["community_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
        ]
      }
      platform_admins: {
        Row: {
          user_id: string
        }
        ComputedFields: never
        Insert: {
          user_id: string
        }
        Update: {
          user_id?: string
        }
        Relationships: []
      }
      profile_field_options: {
        Row: {
          active: boolean
          community_id: string
          created_at: string
          field_id: string
          id: string
          label: NonNullable<Json>
          position: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          community_id: string
          created_at?: string
          field_id: string
          id?: string
          label: NonNullable<Json>
          position: number
        }
        Update: {
          active?: boolean
          community_id?: string
          created_at?: string
          field_id?: string
          id?: string
          label?: NonNullable<Json>
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "profile_field_options_community_id_field_id_fkey"
            columns: ["community_id", "field_id"]
            isOneToOne: false
            referencedRelation: "profile_fields"
            referencedColumns: ["community_id", "id"]
          },
        ]
      }
      profile_fields: {
        Row: {
          active: boolean
          community_id: string
          created_at: string
          for_statuses: string[] | null
          for_substatuses: string[] | null
          id: string
          key: string
          kind: string
          label: NonNullable<Json>
          max_length: number | null
          on_card: boolean
          position: number
          required: boolean
          searchable: boolean
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          community_id: string
          created_at?: string
          for_statuses?: string[] | null
          for_substatuses?: string[] | null
          id?: string
          key: string
          kind: string
          label: NonNullable<Json>
          max_length?: number | null
          on_card?: boolean
          position: number
          required?: boolean
          searchable?: boolean
        }
        Update: {
          active?: boolean
          community_id?: string
          created_at?: string
          for_statuses?: string[] | null
          for_substatuses?: string[] | null
          id?: string
          key?: string
          kind?: string
          label?: NonNullable<Json>
          max_length?: number | null
          on_card?: boolean
          position?: number
          required?: boolean
          searchable?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "profile_fields_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_layout: {
        Row: {
          builtin: string
          community_id: string
          position: number
        }
        ComputedFields: never
        Insert: {
          builtin: string
          community_id: string
          position: number
        }
        Update: {
          builtin?: string
          community_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "profile_layout_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "communities"
            referencedColumns: ["id"]
          },
        ]
      }
      profile_likes: {
        Row: {
          community_id: string
          created_at: string
          liked_user_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          community_id: string
          created_at?: string
          liked_user_id: string
          user_id: string
        }
        Update: {
          community_id?: string
          created_at?: string
          liked_user_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_likes_community_id_liked_user_id_fkey"
            columns: ["community_id", "liked_user_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
          {
            foreignKeyName: "profile_likes_community_id_user_id_fkey"
            columns: ["community_id", "user_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
        ]
      }
      profile_links: {
        Row: {
          comment: string | null
          community_id: string
          created_at: string
          linked_user_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          community_id: string
          created_at?: string
          linked_user_id: string
          user_id: string
        }
        Update: {
          comment?: string | null
          community_id?: string
          created_at?: string
          linked_user_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_links_community_id_linked_user_id_fkey"
            columns: ["community_id", "linked_user_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
          {
            foreignKeyName: "profile_links_community_id_user_id_fkey"
            columns: ["community_id", "user_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
        ]
      }
      profile_people: {
        Row: {
          birth_date: string
          community_id: string
          n: number
          substatus_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          birth_date: string
          community_id: string
          n: number
          substatus_id?: string | null
          user_id: string
        }
        Update: {
          birth_date?: string
          community_id?: string
          n?: number
          substatus_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_people_community_id_substatus_id_fkey"
            columns: ["community_id", "substatus_id"]
            isOneToOne: false
            referencedRelation: "community_options"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "profile_people_community_id_user_id_fkey"
            columns: ["community_id", "user_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
        ]
      }
      profile_value_options: {
        Row: {
          community_id: string
          field_id: string
          n: number
          option_id: string
          substatus_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          community_id: string
          field_id: string
          n?: number
          option_id: string
          substatus_id?: string | null
          user_id: string
        }
        Update: {
          community_id?: string
          field_id?: string
          n?: number
          option_id?: string
          substatus_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_value_options_community_id_field_id_fkey"
            columns: ["community_id", "field_id"]
            isOneToOne: false
            referencedRelation: "profile_fields"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "profile_value_options_community_id_user_id_fkey"
            columns: ["community_id", "user_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
          {
            foreignKeyName: "profile_value_options_field_id_option_id_fkey"
            columns: ["field_id", "option_id"]
            isOneToOne: false
            referencedRelation: "profile_field_options"
            referencedColumns: ["field_id", "id"]
          },
          {
            foreignKeyName: "profile_value_options_substatus_fk"
            columns: ["community_id", "substatus_id"]
            isOneToOne: false
            referencedRelation: "community_options"
            referencedColumns: ["community_id", "id"]
          },
        ]
      }
      profile_values: {
        Row: {
          community_id: string
          field_id: string
          n: number
          substatus_id: string | null
          user_id: string
          value_bool: boolean | null
          value_date: string | null
          value_num: number | null
          value_photo_id: string | null
          value_text: string | null
        }
        ComputedFields: never
        Insert: {
          community_id: string
          field_id: string
          n?: number
          substatus_id?: string | null
          user_id: string
          value_bool?: boolean | null
          value_date?: string | null
          value_num?: number | null
          value_photo_id?: string | null
          value_text?: string | null
        }
        Update: {
          community_id?: string
          field_id?: string
          n?: number
          substatus_id?: string | null
          user_id?: string
          value_bool?: boolean | null
          value_date?: string | null
          value_num?: number | null
          value_photo_id?: string | null
          value_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profile_values_community_id_field_id_fkey"
            columns: ["community_id", "field_id"]
            isOneToOne: false
            referencedRelation: "profile_fields"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "profile_values_community_id_user_id_fkey"
            columns: ["community_id", "user_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
          {
            foreignKeyName: "profile_values_community_id_value_photo_id_fkey"
            columns: ["community_id", "value_photo_id"]
            isOneToOne: false
            referencedRelation: "photos"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "profile_values_substatus_fk"
            columns: ["community_id", "substatus_id"]
            isOneToOne: false
            referencedRelation: "community_options"
            referencedColumns: ["community_id", "id"]
          },
        ]
      }
      profile_views: {
        Row: {
          community_id: string
          viewed_at: string
          viewed_id: string
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          community_id: string
          viewed_at?: string
          viewed_id: string
          viewer_id: string
        }
        Update: {
          community_id?: string
          viewed_at?: string
          viewed_id?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profile_views_community_id_viewed_id_fkey"
            columns: ["community_id", "viewed_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
          {
            foreignKeyName: "profile_views_community_id_viewer_id_fkey"
            columns: ["community_id", "viewer_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          bucket: string
          hits: number
          key_hash: string
          since: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          hits: number
          key_hash: string
          since: string
        }
        Update: {
          bucket?: string
          hits?: number
          key_hash?: string
          since?: string
        }
        Relationships: []
      }
      reactions: {
        Row: {
          chat_id: string
          community_id: string
          created_at: string
          emoji: string
          seq: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          community_id: string
          created_at?: string
          emoji: string
          seq: number
          user_id: string
        }
        Update: {
          chat_id?: string
          community_id?: string
          created_at?: string
          emoji?: string
          seq?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reactions_chat_id_seq_fkey"
            columns: ["chat_id", "seq"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["chat_id", "seq"]
          },
          {
            foreignKeyName: "reactions_community_id_user_id_fkey"
            columns: ["community_id", "user_id"]
            isOneToOne: false
            referencedRelation: "members"
            referencedColumns: ["community_id", "user_id"]
          },
        ]
      }
      status_slots: {
        Row: {
          community_id: string
          count: number
          position: number
          status_id: string
          substatus_id: string
        }
        ComputedFields: never
        Insert: {
          community_id: string
          count: number
          position: number
          status_id: string
          substatus_id: string
        }
        Update: {
          community_id?: string
          count?: number
          position?: number
          status_id?: string
          substatus_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "status_slots_community_id_status_id_fkey"
            columns: ["community_id", "status_id"]
            isOneToOne: false
            referencedRelation: "community_options"
            referencedColumns: ["community_id", "id"]
          },
          {
            foreignKeyName: "status_slots_community_id_substatus_id_fkey"
            columns: ["community_id", "substatus_id"]
            isOneToOne: false
            referencedRelation: "community_options"
            referencedColumns: ["community_id", "id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      ad_filter: { Args: { p_community: string }; Returns: Json }
      ad_view: { Args: { p_ad: string; p_community: string }; Returns: Json }
      add_album_photo: {
        Args: { p_album: string; p_community: string; p_photo: Json }
        Returns: Json
      }
      add_community_admin: {
        Args: { p_community: string; p_email: string; p_username: string }
        Returns: Json
      }
      add_profile_photo: {
        Args: { p_community: string; p_photo: Json; p_slot: Json }
        Returns: Json
      }
      admin_chat: { Args: { p_community: string }; Returns: string }
      admin_member: {
        Args: { p_community: string; p_user: string }
        Returns: Json
      }
      album_list: {
        Args: { p_community: string; p_owner: string }
        Returns: {
          cover: string
          id: string
          locked: boolean
          name: string
          photos: number
        }[]
      }
      album_view: {
        Args: { p_album: string; p_community: string }
        Returns: Json
      }
      applicant_notice: {
        Args: { p_chat: string; p_community: string }
        Returns: Json
      }
      application_screen: { Args: { p_community: string }; Returns: Json }
      apply_to_group: {
        Args: { p_application: Json; p_chat: string; p_community: string }
        Returns: string
      }
      calendar_month: {
        Args: { p_chat: string; p_community: string; p_month: string }
        Returns: {
          body: string
          created_by: string
          headline: string
          id: string
          on_date: string
        }[]
      }
      chat_header: {
        Args: { p_chat: string; p_community: string }
        Returns: {
          allow_commenting: boolean
          allow_post_editing: boolean
          allow_reactions: boolean
          blocked: boolean
          calendar: boolean
          can_post: boolean
          chat_id: string
          info_headline: string
          kind: string
          last_read_seq: number
          last_seq: number
          manage: boolean
          my_role: string
          name: string
          other_user_id: string
        }[]
      }
      chat_list: {
        Args: { p_community: string; p_limit?: number }
        Returns: {
          chat_id: string
          kind: string
          last_message_at: string
          name: string
          other_icon: string
          other_user_id: string
          preview: string
          unread: number
        }[]
      }
      chat_list_page: {
        Args: {
          p_community: string
          p_limit?: number
          p_offset?: number
          p_query?: string
        }
        Returns: {
          chat_id: string
          kind: string
          last_message_at: string
          name: string
          other_icon: string
          other_user_id: string
          preview: string
          unread: number
        }[]
      }
      count_profiles: { Args: { p_community: string }; Returns: number }
      create_album: {
        Args: { p_community: string; p_name: string }
        Returns: string
      }
      create_community:
        | {
            Args: {
              p_headline: string
              p_name: string
              p_site: string
              p_slug: string
            }
            Returns: string
          }
        | {
            Args: { p_headline: string; p_name: string; p_slug: string }
            Returns: string
          }
      create_community_with_admin: {
        Args: {
          p_admin_email: string
          p_admin_username: string
          p_headline: string
          p_name: string
          p_site: string
          p_slug: string
        }
        Returns: string
      }
      decide_application: {
        Args: { p_application: string; p_decision: string }
        Returns: Json
      }
      delete_ad: { Args: { p_ad: string; p_community: string }; Returns: Json }
      delete_album: {
        Args: { p_album: string; p_community: string }
        Returns: Json
      }
      delete_event: {
        Args: { p_chat: string; p_community: string; p_event: string }
        Returns: undefined
      }
      delete_group: {
        Args: { p_chat: string; p_community: string }
        Returns: Json
      }
      delete_message: {
        Args: { p_chat: string; p_community: string; p_seq: number }
        Returns: Json
      }
      delete_my_account: { Args: { p_community: string }; Returns: Json }
      edit_message: {
        Args: {
          p_body: string
          p_chat: string
          p_community: string
          p_seq: number
        }
        Returns: undefined
      }
      find_dm: {
        Args: { p_community: string; p_user: string }
        Returns: string
      }
      find_new: {
        Args: {
          p_community: string
          p_groups?: boolean
          p_limit?: number
          p_query: string
          p_users?: boolean
        }
        Returns: {
          district_id: string
          headline: string
          icon: string
          id: string
          kind: string
          name: string
          place: string
          status_id: string
        }[]
      }
      group_assignments: {
        Args: { p_community: string; p_user: string }
        Returns: Json
      }
      group_candidates: {
        Args: {
          p_chat: string
          p_community: string
          p_limit?: number
          p_query?: string
        }
        Returns: {
          icon: string
          user_id: string
          username: string
        }[]
      }
      group_card: {
        Args: { p_chat: string; p_community: string }
        Returns: Json
      }
      group_icon: {
        Args: { p_chat: string; p_community: string }
        Returns: string
      }
      group_info: {
        Args: { p_chat: string; p_community: string }
        Returns: Json
      }
      group_member: {
        Args: { p_chat: string; p_community: string; p_user: string }
        Returns: Json
      }
      group_settings: {
        Args: { p_chat: string; p_community: string }
        Returns: Json
      }
      join_check: {
        Args: { p_community: string; p_email: string; p_username: string }
        Returns: {
          email_exists: boolean
          username_taken: boolean
        }[]
      }
      join_community: {
        Args: { p_community: string; p_consents: Json; p_username: string }
        Returns: undefined
      }
      join_group: {
        Args: { p_chat: string; p_community: string }
        Returns: undefined
      }
      join_notice_due: { Args: { p_email: string }; Returns: boolean }
      join_prepare: {
        Args: {
          p_community: string
          p_email: string
          p_site: string
          p_username: string
        }
        Returns: {
          auth_email: string
          user_id: string
          username_taken: boolean
        }[]
      }
      leave_chat: {
        Args: { p_chat: string; p_community: string; p_mode: string }
        Returns: Json
      }
      list_messages: {
        Args: {
          p_after?: number
          p_before?: number
          p_chat: string
          p_community: string
          p_limit?: number
        }
        Returns: {
          author_icon: string
          author_id: string
          author_name: string
          author_status_id: string
          body: string
          client_id: string
          created_at: string
          edited_at: string
          kind: string
          my_reaction: string
          photo: Json
          reactions: Json
          reply_author: string
          reply_photo: string
          reply_snippet: string
          reply_to_seq: number
          seq: number
        }[]
      }
      listed_groups: {
        Args: { p_community: string; p_limit?: number }
        Returns: {
          headline: string
          id: string
          name: string
        }[]
      }
      login_code_new: {
        Args: { p_holder_hash: string; p_kind: string; p_user: string }
        Returns: string
      }
      login_lookup: {
        Args: { p_community: string; p_login: string; p_site: string }
        Returns: {
          auth_email: string
          confirmed: boolean
          email: string
          user_id: string
        }[]
      }
      mark_read: {
        Args: { p_chat: string; p_community: string; p_seq: number }
        Returns: undefined
      }
      mark_social_seen: {
        Args: { p_community: string; p_kind: string }
        Returns: undefined
      }
      member_ads: {
        Args: { p_community: string; p_user: string }
        Returns: {
          ages: number[]
          author_icon: string
          district_id: string
          headline: string
          id: string
          looking_for: string[]
          photo_at: string
          photo_path: string
          photo_taken_in_app: boolean
          photo_thumb: string
          place: string
          published_at: string
          score: number
          stars: number
          status_id: string
          user_id: string
          username: string
        }[]
      }
      member_email: {
        Args: { p_community: string; p_username: string }
        Returns: string
      }
      member_names: {
        Args: { p_community: string; p_limit?: number; p_query: string }
        Returns: {
          icon: string
          user_id: string
          username: string
        }[]
      }
      my_account: {
        Args: { p_community: string }
        Returns: {
          can_create_groups: boolean
          icon: string
          role: string
          state: string
          username: string
        }[]
      }
      my_admin_groups: {
        Args: { p_community: string }
        Returns: {
          chat_id: string
          name: string
          open_applications: number
        }[]
      }
      my_album_photos: {
        Args: { p_community: string; p_limit?: number }
        Returns: {
          id: string
          path: string
          taken_at: string
          taken_in_app: boolean
          thumb_path: string
        }[]
      }
      my_application: { Args: { p_community: string }; Returns: Json }
      my_blocks: {
        Args: { p_community: string }
        Returns: {
          created_at: string
          icon: string
          user_id: string
          username: string
        }[]
      }
      my_likes: {
        Args: { p_community: string }
        Returns: {
          icon: string
          is_new: boolean
          liked_at: string
          match: boolean
          user_id: string
          username: string
        }[]
      }
      my_visitors: {
        Args: { p_community: string }
        Returns: {
          i_like: boolean
          icon: string
          is_new: boolean
          likes_me: boolean
          user_id: string
          username: string
          viewed_at: string
        }[]
      }
      open_album: {
        Args: { p_album: string; p_community: string; p_password: string }
        Returns: string
      }
      open_dm: {
        Args: { p_community: string; p_user: string }
        Returns: string
      }
      platform_communities:
        | {
            Args: Record<PropertyKey, never>
            Returns: {
              admins: string[]
              direct_join: boolean
              id: string
              members: number
              name: string
              slug: string
            }[]
          }
        | {
            Args: { p_site: string }
            Returns: {
              admins: string[]
              direct_join: boolean
              id: string
              members: number
              name: string
              slug: string
            }[]
          }
      profile: { Args: { p_community: string; p_user: string }; Returns: Json }
      profile_social: {
        Args: { p_community: string; p_user: string }
        Returns: Json
      }
      rate_limit_refund: {
        Args: { p_bucket: string; p_keys: string[] }
        Returns: undefined
      }
      rate_limit_take: {
        Args: {
          p_bucket: string
          p_keys: string[]
          p_max: number[]
          p_window_seconds: number
        }
        Returns: number
      }
      reaction_details: {
        Args: { p_chat: string; p_community: string; p_seq: number }
        Returns: {
          emoji: string
          user_id: string
          username: string
        }[]
      }
      record_profile_view: {
        Args: { p_community: string; p_user: string }
        Returns: undefined
      }
      remove_album_photo: {
        Args: { p_community: string; p_photo: string }
        Returns: Json
      }
      remove_member: {
        Args: { p_community: string; p_user: string }
        Returns: Json
      }
      remove_profile_photo: {
        Args: { p_community: string; p_photo: string }
        Returns: Json
      }
      reorder_profile_layout: {
        Args: { p_community: string; p_items: string[] }
        Returns: undefined
      }
      reset_confirm: {
        Args: {
          p_code: string
          p_community: string
          p_login: string
          p_site: string
        }
        Returns: {
          auth_email: string
          user_id: string
        }[]
      }
      reset_finish: { Args: { p_user: string }; Returns: undefined }
      roster_applications: {
        Args: {
          p_after_at?: string
          p_after_id?: string
          p_chat?: string
          p_community: string
          p_limit?: number
          p_query?: string
        }
        Returns: {
          application_id: string
          applied_at: string
          message: string
          notes: string
          real_name_1: string
          real_name_2: string
          state_1: number
          state_2: number
          state_3: number
          status_id: string
          user_id: string
          username: string
        }[]
      }
      roster_members: {
        Args: {
          p_after?: string
          p_chat?: string
          p_community: string
          p_limit?: number
          p_query?: string
        }
        Returns: {
          notes: string
          real_name_1: string
          real_name_2: string
          state_1: number
          state_2: number
          state_3: number
          status_id: string
          user_id: string
          username: string
        }[]
      }
      save_ad: {
        Args: {
          p_ad: string
          p_body: string
          p_community: string
          p_district: string
          p_headline: string
          p_looking_for: string[]
          p_photo?: Json
          p_place: string
        }
        Returns: Json
      }
      save_ad_filter: {
        Args: { p_community: string; p_filter: Json }
        Returns: undefined
      }
      save_admin_record: {
        Args: { p_community: string; p_record: Json; p_user: string }
        Returns: undefined
      }
      save_application: {
        Args: { p_application: Json; p_community: string }
        Returns: Json
      }
      save_community_options: {
        Args: {
          p_community: string
          p_items: Json
          p_list: string
          p_parent?: string
        }
        Returns: undefined
      }
      save_community_settings: {
        Args: { p_community: string; p_settings: Json }
        Returns: undefined
      }
      save_community_start: {
        Args: { p_community: string; p_start: Json }
        Returns: string
      }
      save_event: {
        Args: {
          p_chat: string
          p_community: string
          p_data: Json
          p_event: string
        }
        Returns: string
      }
      save_group: {
        Args: { p_chat: string; p_community: string; p_group: Json }
        Returns: string
      }
      save_group_record: {
        Args: {
          p_chat: string
          p_community: string
          p_record: Json
          p_user: string
        }
        Returns: undefined
      }
      save_legal_texts: {
        Args: { p_community: string; p_privacy: string; p_terms: string }
        Returns: undefined
      }
      save_like_texts: {
        Args: { p_community: string; p_texts: Json }
        Returns: undefined
      }
      save_profile: {
        Args: { p_community: string; p_profile: Json; p_values?: Json }
        Returns: Json
      }
      save_profile_builtins: {
        Args: { p_community: string; p_settings: Json }
        Returns: undefined
      }
      save_profile_field: {
        Args: { p_community: string; p_field: Json; p_options?: Json }
        Returns: string
      }
      save_required_builtins: {
        Args: { p_community: string; p_keys: string[] }
        Returns: undefined
      }
      save_search_filter: {
        Args: { p_community: string; p_filter: Json }
        Returns: undefined
      }
      save_start_page: {
        Args: { p_community: string; p_start: Json }
        Returns: string[]
      }
      scope_stats: {
        Args: { p_chat?: string; p_community: string }
        Returns: Json
      }
      search_ads: {
        Args: {
          p_after_id?: string
          p_after_published?: string
          p_community: string
          p_limit?: number
        }
        Returns: {
          ages: number[]
          author_icon: string
          district_id: string
          headline: string
          id: string
          looking_for: string[]
          photo_at: string
          photo_path: string
          photo_taken_in_app: boolean
          photo_thumb: string
          place: string
          published_at: string
          score: number
          stars: number
          status_id: string
          user_id: string
          username: string
        }[]
      }
      search_filter: { Args: { p_community: string }; Returns: Json }
      search_profiles: {
        Args: {
          p_after_score?: number
          p_after_user?: string
          p_community: string
          p_limit?: number
        }
        Returns: {
          ages: number[]
          answers: Json
          country_id: string
          district_id: string
          looking_for: string[]
          photo_taken_in_app: boolean
          photo_thumb: string
          place: string
          score: number
          stars: number
          status_id: string
          user_id: string
          username: string
        }[]
      }
      search_profiles_active: {
        Args: {
          p_after_active?: string
          p_after_user?: string
          p_community: string
          p_limit?: number
        }
        Returns: {
          active_at: string
          ages: number[]
          answers: Json
          country_id: string
          district_id: string
          looking_for: string[]
          photo_taken_in_app: boolean
          photo_thumb: string
          place: string
          score: number
          stars: number
          status_id: string
          user_id: string
          username: string
        }[]
      }
      send_application: { Args: { p_community: string }; Returns: Json }
      send_message: {
        Args: {
          p_body: string
          p_chat: string
          p_client_id?: string
          p_community: string
          p_photo?: Json
          p_reply_to?: number
        }
        Returns: Json
      }
      set_album_password: {
        Args: { p_album: string; p_community: string; p_password: string }
        Returns: undefined
      }
      set_community_admin: {
        Args: { p_admin: boolean; p_community: string; p_username: string }
        Returns: Json
      }
      set_group_admin: {
        Args: { p_chat: string; p_community: string; p_user: string }
        Returns: undefined
      }
      set_group_admin_role: {
        Args: {
          p_admin: boolean
          p_chat: string
          p_community: string
          p_user: string
        }
        Returns: undefined
      }
      set_group_icon: {
        Args: { p_chat: string; p_community: string; p_path: string }
        Returns: string
      }
      set_group_member: {
        Args: {
          p_chat: string
          p_community: string
          p_on: boolean
          p_user: string
        }
        Returns: Json
      }
      set_group_rights: {
        Args: { p_community: string; p_on: boolean; p_user: string }
        Returns: undefined
      }
      set_like: {
        Args: { p_community: string; p_like: boolean; p_user: string }
        Returns: Json
      }
      set_member_status: {
        Args: { p_community: string; p_status: string; p_user: string }
        Returns: undefined
      }
      set_note: {
        Args: { p_community: string; p_note: Json; p_subject: string }
        Returns: undefined
      }
      set_profile_link: {
        Args: { p_community: string; p_linked: string; p_on: boolean }
        Returns: undefined
      }
      set_profile_link_comment: {
        Args: { p_comment: string; p_community: string; p_linked: string }
        Returns: undefined
      }
      set_reaction: {
        Args: {
          p_chat: string
          p_community: string
          p_emoji: string
          p_seq: number
        }
        Returns: Json
      }
      signup_confirm: {
        Args: {
          p_code: string
          p_email: string
          p_holder_hash: string
          p_site: string
        }
        Returns: {
          auth_email: string
          user_id: string
        }[]
      }
      signup_resend: {
        Args: { p_email: string; p_holder_hash: string; p_site: string }
        Returns: {
          code: string
          user_id: string
        }[]
      }
      site_communities: {
        Args: { p_site: string }
        Returns: {
          headline: string
          name: string
          slug: string
          state: string
        }[]
      }
      site_join_prepare: {
        Args: { p_email: string; p_site: string }
        Returns: {
          auth_email: string
          user_id: string
        }[]
      }
      submit_application: {
        Args: { p_application: Json; p_community: string }
        Returns: string
      }
      unblock: {
        Args: { p_community: string; p_user: string }
        Returns: undefined
      }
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
