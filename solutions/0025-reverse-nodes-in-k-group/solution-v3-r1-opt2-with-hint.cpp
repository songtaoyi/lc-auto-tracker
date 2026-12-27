/**
 * Definition for singly-linked list.
 * struct ListNode {
 *     int val;
 *     ListNode *next;
 *     ListNode() : val(0), next(nullptr) {}
 *     ListNode(int x) : val(x), next(nullptr) {}
 *     ListNode(int x, ListNode *next) : val(x), next(next) {}
 * };
 */
class Solution {
public:
    ListNode* reverseKGroup(ListNode* head, int k) {
        if (k <= 1 || head == nullptr) return head;
        ListNode dummy(0, head);
        ListNode* groupPrev = &dummy;

        while (true) {
            ListNode* probe = groupPrev;
            for (int i = 0; i < k; ++i) {
                probe = probe->next;
                if (probe == nullptr) return dummy.next;
            }
            ListNode* groupTail = groupPrev->next; 
            for (int i = 1; i < k; ++i) {
                ListNode* nodeToMove = groupTail->next;
                groupTail->next = nodeToMove->next;
                nodeToMove->next = groupPrev->next;
                groupPrev->next = nodeToMove;
            }
            groupPrev = groupTail;
        }
    }
};