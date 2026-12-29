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
        ListNode* currentKDummyHead = &dummy;

        while (true) {
            ListNode* tail = currentKDummyHead;
            for (int i = 0; i < k; ++i) {
                tail = tail->next;
                if (tail == nullptr) return dummy.next;
            }
            ListNode* tobeTailInCurrentK = currentKDummyHead->next; 
            for (int i = 1; i < k; ++i) {
                ListNode* temp = tobeTailInCurrentK->next;
                tobeTailInCurrentK->next = temp->next;
                temp->next = currentKDummyHead->next;
                currentKDummyHead->next = temp;
            }
            currentKDummyHead = tobeTailInCurrentK;
        }
    }
};