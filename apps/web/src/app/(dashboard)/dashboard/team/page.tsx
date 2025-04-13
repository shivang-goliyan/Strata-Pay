'use client'

import { useEffect, useState, useCallback } from 'react'
import { Loader2, UserPlus, Trash2, Users, User, Info } from 'lucide-react'
import { fetchTeamMembers, inviteMember, updateMemberRole, removeMember, ApiError } from '@/lib/api'
import { useAuth } from '@/hooks/use-auth'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'

interface Member {
  id: string
  email: string
  role: string
  status: string
  lastLoginAt: string | null
  createdAt: string
}

export default function TeamPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === 'TENANT_ADMIN'

  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)

  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('MEMBER')
  const [inviting, setInviting] = useState(false)

  const [removeTarget, setRemoveTarget] = useState<Member | null>(null)
  const [removing, setRemoving] = useState(false)

  const [updatingRole, setUpdatingRole] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setMembers(await fetchTeamMembers())
    } catch {
      //
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault()
    setInviting(true)
    try {
      await inviteMember(inviteEmail, inviteRole)
      toast('Invite sent', 'success')
      setInviteOpen(false)
      setInviteEmail('')
      setInviteRole('MEMBER')
      load()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to send invite', 'error')
    } finally {
      setInviting(false)
    }
  }

  async function handleRoleChange(memberId: string, newRole: string) {
    setUpdatingRole(memberId)
    try {
      await updateMemberRole(memberId, newRole)
      setMembers(prev => prev.map(m => m.id === memberId ? { ...m, role: newRole } : m))
      toast('Role updated', 'success')
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to update role', 'error')
    } finally {
      setUpdatingRole(null)
    }
  }

  async function handleRemove() {
    if (!removeTarget) return
    setRemoving(true)
    try {
      await removeMember(removeTarget.id)
      toast('Member removed', 'success')
      setRemoveTarget(null)
      load()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to remove member', 'error')
    } finally {
      setRemoving(false)
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Team Management</h1>
          <p className="mt-1 text-sm text-muted-foreground">Manage your organization&apos;s members and their access permissions.</p>
        </div>
        {isAdmin && (
          <Button onClick={() => setInviteOpen(true)} className="gap-2 w-fit">
            <UserPlus className="h-4 w-4" />
            Invite Member
          </Button>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50">
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Name</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Email</th>
                <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Role</th>
                {isAdmin && <th className="px-6 py-4 text-right text-xs font-semibold uppercase tracking-wider text-slate-500 border-b">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                [...Array(3)].map((_, i) => (
                  <tr key={i}>
                    <td className="px-6 py-4"><div className="flex items-center gap-3"><Skeleton className="h-10 w-10 rounded-full" /><Skeleton className="h-4 w-28" /></div></td>
                    <td className="px-6 py-4"><Skeleton className="h-4 w-40" /></td>
                    <td className="px-6 py-4"><Skeleton className="h-8 w-28" /></td>
                    {isAdmin && <td className="px-6 py-4"><Skeleton className="h-4 w-8 ml-auto" /></td>}
                  </tr>
                ))
              ) : members.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 4 : 3} className="px-6 py-12 text-center">
                    <Users className="h-10 w-10 text-muted-foreground/40 mx-auto mb-3" />
                    <p className="text-sm text-muted-foreground">No team members yet</p>
                    {isAdmin && (
                      <Button size="sm" className="mt-3" onClick={() => setInviteOpen(true)}>
                        Invite your first member
                      </Button>
                    )}
                  </td>
                </tr>
              ) : (
                members.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="whitespace-nowrap px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 flex-shrink-0 rounded-full bg-slate-100 flex items-center justify-center border border-slate-200">
                          <User className="h-4 w-4 text-slate-400" />
                        </div>
                        <div className="font-medium">{m.email.split('@')[0]}</div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-muted-foreground">{m.email}</td>
                    <td className="whitespace-nowrap px-6 py-4">
                      {isAdmin && m.id !== user?.sub ? (
                        <Select
                          value={m.role}
                          onValueChange={(v) => handleRoleChange(m.id, v)}
                          disabled={updatingRole === m.id}
                        >
                          <SelectTrigger className="w-32 h-8">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="TENANT_ADMIN">Admin</SelectItem>
                            <SelectItem value="MEMBER">Member</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : (
                        <span className="text-sm font-medium text-slate-600">
                          {m.role === 'TENANT_ADMIN' ? 'Admin' : 'Member'}
                        </span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="whitespace-nowrap px-6 py-4 text-right">
                        {m.id !== user?.sub && (
                          <button
                            className="text-slate-400 hover:text-red-500 transition-colors"
                            onClick={() => setRemoveTarget(m)}
                          >
                            <Trash2 className="h-5 w-5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {!loading && members.length > 0 && (
          <div className="flex items-center justify-between border-t px-6 py-4">
            <div className="text-sm text-muted-foreground">
              Showing <span className="font-medium text-foreground">1</span> to{' '}
              <span className="font-medium text-foreground">{members.length}</span> of{' '}
              <span className="font-medium text-foreground">{members.length}</span> results
            </div>
          </div>
        )}
      </div>

      {/* Invite dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Invite Team Member</DialogTitle>
            <DialogDescription>Send an invitation to join your workspace.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleInvite} className="space-y-6">
            <div>
              <label className="block text-sm font-medium mb-2">Email Address</label>
              <Input
                type="email"
                value={inviteEmail}
                onChange={e => setInviteEmail(e.target.value)}
                placeholder="colleague@company.com"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2">Assigned Role</label>
              <Select value={inviteRole} onValueChange={setInviteRole}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="TENANT_ADMIN">Admin</SelectItem>
                  <SelectItem value="MEMBER">Member</SelectItem>
                </SelectContent>
              </Select>
              <p className="mt-2 text-xs text-muted-foreground">
                Administrators can manage billing and team members. Members can only see reports.
              </p>
            </div>
            <div className="rounded-lg bg-primary/5 p-4 border border-primary/10">
              <div className="flex gap-3">
                <Info className="h-4 w-4 text-primary flex-shrink-0 mt-0.5" />
                <p className="text-xs text-primary leading-tight font-medium">
                  Your plan allows for 10 more team members. Upgrade for unlimited seats.
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" type="button" onClick={() => setInviteOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={inviting}>
                {inviting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Send Invitation
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Remove confirmation */}
      <Dialog open={!!removeTarget} onOpenChange={() => setRemoveTarget(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Remove Member</DialogTitle>
            <DialogDescription>
              Remove <strong>{removeTarget?.email}</strong> from the team? This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoveTarget(null)} disabled={removing}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleRemove} disabled={removing}>
              {removing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
