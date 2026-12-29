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
    ListNode* reverseList(ListNode* head) {
        if(head == nullptr)
            return head;
        ListNode dummy(0, head);
        while(head->next != nullptr){
            ListNode* temp = head->next;
            head->next = temp->next;
            temp->next = dummy.next;
            dummy.next = temp;
        }
        return dummy.next;
    }
};